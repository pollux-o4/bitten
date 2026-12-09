// goal-core/m2 · WF-002: 모델 받기(가짜 fetch·임시 폴더·가짜 공간). 실제 다운로드 없음.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createModelDownloads } from './model-download.ts';

const BYTES = new Uint8Array(4096).fill(7);
const fakeFetch = (bytes = BYTES, length: string | null = String(bytes.length)) =>
  vi.fn(
    async () => new Response(bytes, { headers: length ? { 'content-length': length } : {} }),
  ) as unknown as typeof fetch;
const space = (free: number) => ({ statfs: async () => ({ total: 1e12, free }) });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
};

describe('모델 받기', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'bitten-models-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const dto = { name: 'flux.safetensors', url: 'https://example.test/flux.safetensors', directory: 'checkpoints' };

  it('core_m2_model_download_rejected_before_start_when_space_low', async () => {
    const d = createModelDownloads({ probe: space(100), fetchFn: fakeFetch(), folderOf: async () => dir });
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
});
