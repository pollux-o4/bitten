import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { AssetDto, JobDto, TaskDto, UploadDto } from '@bitten/contracts';
import type { ComfyPort, EditRequest } from '@bitten/domain';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { createMemoryStore } from './store.ts';

const tick = (
  store: Parameters<typeof createReconciler>[0],
  engines: Parameters<typeof createEngineRegistry>[0],
  now?: () => number,
) => createReconciler(store, createEngineRegistry(engines), now).tick();

function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

async function start(engines: ComfyPort[]) {
  const store = createMemoryStore();
  const server = createApp({ engines: createEngineRegistry(engines), store, now: () => 1, random: () => 0.5 });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  const url = (p: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}${p}`;
  const upload = async (bytes: Uint8Array) => {
    const res = await fetch(url('/api/uploads'), {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      body: bytes as Uint8Array<ArrayBuffer>,
    });
    return { status: res.status, body: res.ok ? v.parse(UploadDto, await res.json()) : undefined };
  };
  const edit = (body: unknown) =>
    fetch(url('/api/edits'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { store, url, upload, edit };
}

/** 가짜 엔진 + 받은 편집 요청 기록. */
function spyEngine(id: string, tasks?: readonly string[]) {
  const base = createFakeComfy(id, tasks ? { tasks } : {});
  const calls: { uploads: string[]; edits: EditRequest[] } = { uploads: [], edits: [] };
  const engine: ComfyPort = {
    ...base,
    upload: async (b, name) => {
      calls.uploads.push(name);
      return base.upload(b, name);
    },
    submitEdit: async (req) => {
      calls.edits.push(req);
      return base.submitEdit(req);
    },
  };
  return { engine, calls };
}

describe('EDIT-001·002 편집 API', () => {
  it('edit_001_tasks_list_only_tasks_some_engine_can_run', async () => {
    const { url } = await start([createFakeComfy('a', { tasks: ['head-swap'] }), createFakeComfy('b', { tasks: [] })]);
    const tasks = v.parse(v.array(TaskDto), await (await fetch(url('/api/tasks'))).json());
    expect(tasks.map((t) => t.id)).toEqual(['head-swap']);
    expect(tasks[0]).toMatchObject({ needsReference: true, needsPrompt: false, label: '머리 교체' });
  });

  it('edit_002_upload_reads_size_and_rejects_non_images', async () => {
    const { upload } = await start([createFakeComfy('a')]);
    const ok = await upload(png(1000, 1500));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ width: 1000, height: 1500 });
    expect((await upload(new TextEncoder().encode('GIF89a nope nope nope'))).status).toBe(415);
  });

  it('edit_002_edit_uploads_inputs_to_engine_and_results_record_task_and_source', async () => {
    const spy = spyEngine('a');
    const { store, upload, edit } = await start([spy.engine]);
    const src = (await upload(png(1000, 1500))).body;
    const ref = (await upload(png(1200, 900))).body;
    const res = await edit({ task: 'head-swap', source: { upload: src?.id }, reference: { upload: ref?.id }, seed: 4 });
    expect(res.status).toBe(200);
    const [job] = v.parse(v.array(JobDto), await res.json());
    expect(job).toMatchObject({ task: 'head-swap', sourceId: src?.id, aspect: '2:3', model: 'qwen-image-turbo' });
    // 출력은 원본 비율 1MP(32 격자)
    expect([job?.width, job?.height]).toEqual([832, 1248]);
    expect(spy.calls.uploads).toHaveLength(2);
    expect(spy.calls.edits[0]).toMatchObject({
      task: 'head-swap',
      seed: 4,
      source: { name: `bitten/${spy.calls.uploads[0]}`, width: 1000, height: 1500 },
      reference: { width: 1200, height: 900 },
    });
    for (let i = 0; i < 3; i++) await tick(store, [spy.engine], () => 2);
    const asset = v.parse(AssetDto, store.assets.list()[0]);
    expect(asset).toMatchObject({ task: 'head-swap', sourceId: src?.id });
  });

  it('edit_002_gallery_asset_can_be_the_source', async () => {
    const spy = spyEngine('a');
    const { store, edit } = await start([spy.engine]);
    await store.assets.put(
      {
        id: 'as1',
        jobId: 'j',
        prompt: 'p',
        model: 'm',
        width: 1024,
        height: 1024,
        seed: 1,
        createdAt: 1,
        favorite: false,
        location: 'library',
      },
      png(1024, 1024),
    );
    const res = await edit({ task: 'instruct-edit', prompt: 'make it night', source: { asset: 'as1' } });
    expect(res.status).toBe(200);
    expect(spy.calls.edits[0]?.reference).toBeUndefined();
    expect(spy.calls.edits[0]).toMatchObject({ prompt: 'make it night', width: 1024, height: 1024 });
  });

  it('edit_001_edit_validation', async () => {
    const { upload, edit } = await start([createFakeComfy('a', { tasks: ['instruct-edit', 'head-swap'] })]);
    const src = (await upload(png(800, 800))).body;
    const source = { upload: src?.id };
    expect((await edit({ task: 'nope', source })).status).toBe(400);
    expect((await edit({ task: 'head-swap', source })).status).toBe(400); // 참고 이미지 필요
    expect((await edit({ task: 'instruct-edit', source })).status).toBe(400); // 지시 필요
    expect((await edit({ task: 'pose-edit', source, reference: source })).status).toBe(400); // 엔진에 없음
    expect((await edit({ task: 'instruct-edit', prompt: 'x', source: { upload: 'missing' } })).status).toBe(404);
  });
});
