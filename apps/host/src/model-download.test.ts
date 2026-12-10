// goal-core/m2 · WF-002: 모델 받기(가짜 fetch·임시 폴더·가짜 공간). 실제 다운로드 없음.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createModelDownloads } from './model-download.ts';

// 최소 safetensors: 8바이트 머리 길이(LE) + JSON 머리 + 텐서 바이트.
const BYTES = (() => {
  const header = new TextEncoder().encode(JSON.stringify({ w: { dtype: 'F32', shape: [1], data_offsets: [0, 4] } }));
  const out = new Uint8Array(8 + header.length + 4);
  new DataView(out.buffer).setBigUint64(0, BigInt(header.length), true);
  out.set(header, 8);
  return out;
})();
const fakeFetch = (bytes = BYTES, length: string | null = String(bytes.length)) =>
  vi.fn(
    async () => new Response(bytes, { headers: length ? { 'content-length': length } : {} }),
  ) as unknown as typeof fetch;
const space = (free: number) => ({ statfs: async () => ({ total: 1e12, free }) });
const until = async (ok: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 100 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 10));
};

describe('모델 받기', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'bitten-models-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const dto = { name: 'flux.safetensors', url: 'https://example.test/flux.safetensors', directory: 'checkpoints' };

  it('core_m2_model_download_rejected_before_start_when_space_low', async () => {
    const d = createModelDownloads({ probe: space(BYTES.length - 1), fetchFn: fakeFetch(), folderOf: async () => dir });
    await expect(d.start('amd', dto)).rejects.toMatchObject({ status: 507, code: 'space.insufficient' });
    expect(await readdir(dir)).toEqual([]);
    expect(d.list()).toEqual([]);
  });

  it('wf_002_model_download_writes_into_engine_folder_with_progress', async () => {
    const d = createModelDownloads({ probe: space(1e9), fetchFn: fakeFetch(), folderOf: async () => dir });
    const s = await d.start('amd', dto);
    await until(() => s.status !== 'running');
    expect(s).toMatchObject({ status: 'done', received: BYTES.length, total: BYTES.length });
    expect(await readdir(dir)).toEqual(['flux.safetensors']);
    expect((await readFile(join(dir, 'flux.safetensors'))).length).toBe(BYTES.length);
  });

  it('wf_002_model_download_skips_present_and_rejects_unknown_size_or_bad_name', async () => {
    await writeFile(join(dir, 'flux.safetensors'), 'x');
    const f = fakeFetch();
    const d = createModelDownloads({ probe: space(1e9), fetchFn: f, folderOf: async () => dir });
    expect((await d.start('amd', dto)).status).toBe('done');
    expect(f).not.toHaveBeenCalled();
    const unknown = createModelDownloads({
      probe: space(1e9),
      fetchFn: fakeFetch(BYTES, null),
      folderOf: async () => dir,
    });
    await expect(unknown.start('amd', { ...dto, name: 'other.safetensors' })).rejects.toMatchObject({ status: 502 });
    for (const bad of [{ name: '../x' }, { directory: '../etc' }, { directory: 'a/b' }]) {
      await expect(d.start('amd', { ...dto, ...bad })).rejects.toMatchObject({ status: 400 });
    }
    expect((await readdir(dir)).sort()).toEqual(['flux.safetensors']);
  });

  it('wf_002_model_download_truncated_is_not_kept', async () => {
    const d = createModelDownloads({
      probe: space(1e9),
      fetchFn: fakeFetch(BYTES, String(BYTES.length * 2)),
      folderOf: async () => dir,
    });
    const s = await d.start('amd', dto);
    await until(() => s.status !== 'running');
    expect(s.status).toBe('failed');
    expect(await readdir(dir)).toEqual([]);
  });

  it('wf_002_model_download_rejects_non_safetensors_body', async () => {
    // 크기는 맞지만 내용이 모델이 아닌 응답(로그인·오류 HTML 등)은 모델 폴더에 넣지 않는다
    const html = new TextEncoder().encode('<!doctype html><title>Sign in</title>'.padEnd(4096, ' '));
    const d = createModelDownloads({ probe: space(1e9), fetchFn: fakeFetch(html), folderOf: async () => dir });
    const s = await d.start('amd', dto);
    await until(() => s.status !== 'running');
    expect(s.status).toBe('failed');
    expect(await readdir(dir)).toEqual([]);
  });

  it('wf_002_model_download_cancel_aborts_and_removes_part_file', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(BYTES.subarray(0, 8));
      },
    });
    const fetchFn = vi.fn(
      async () => new Response(stream, { headers: { 'content-length': String(BYTES.length * 10) } }),
    ) as unknown as typeof fetch;
    const d = createModelDownloads({ probe: space(1e9), fetchFn, folderOf: async () => dir });
    const s = await d.start('amd', dto);
    await until(() => s.received > 0);
    expect(s.status).toBe('running');
    d.cancel('amd', { name: dto.name, directory: dto.directory });
    expect(d.list()).toEqual([]);
    await until(async () => (await readdir(dir)).length === 0);
    expect(await readdir(dir)).toEqual([]);
  });
});
