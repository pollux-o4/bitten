import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { AssetDto, AssetListItemDto, JobDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import * as v from 'valibot';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { createMemoryStore } from './store.ts';

const tick = (
  store: Parameters<typeof createReconciler>[0],
  engines: Parameters<typeof createEngineRegistry>[0],
  now?: () => number,
) => createReconciler(store, createEngineRegistry(engines), now).tick();

vi.mock('@bitten/domain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@bitten/domain')>();
  return {
    ...actual,
    sizeFor: (aspect: string) => (aspect === '16:9' ? { width: 1344, height: 768 } : { width: 1024, height: 1024 }),
    nextStatus: (current: string, engine: string) =>
      current === 'done' || current === 'failed' || current === 'canceled' ? current : engine,
  };
});

async function startTestApp(engines: ComfyPort[]) {
  const store = createMemoryStore();
  let t = 1000;
  const server = createApp({ engines: createEngineRegistry(engines), store, now: () => ++t, random: () => 0.5 });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = (path: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
  return { server, store, url };
}

/** 프롬프트·크기만 있는 사용자 워크플로(WF-002). 생성은 이 워크플로 실행으로 한다(ADR-0005). */
const WF = {
  '5': { class_type: 'CLIPTextEncode', inputs: { text: 'x' } },
  '7': { class_type: 'EmptyLatentImage', inputs: { width: 1344, height: 768, batch_size: 1 } },
  '10': { class_type: 'SaveImage', inputs: { filename_prefix: 'x' } },
};
const engineOf = (id: string, opts: Parameters<typeof createFakeComfy>[1] = {}) =>
  createFakeComfy(id, { ...opts, workflows: { 'w.json': WF } });
const runBody = (prompt: string, extra: Record<string, unknown> = {}) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ values: { '5.text': prompt }, ...extra }),
});
const runPath = (engine: string) => `/api/workflows/${encodeURIComponent(`${engine}:w.json`)}/runs`;

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length > 0) servers.pop()?.close();
});

describe('gen_001_and_job_001', () => {
  it('gen_001_submit: 워크플로 실행은 count만큼 작업을 만들고 즉시 GET /api/jobs에 보인다', async () => {
    const { server, url } = await startTestApp([engineOf('amd')]);
    servers.push(server);

    const res = await fetch(url(runPath('amd')), runBody('a cat', { count: 2 }));
    expect(res.status).toBe(200);
    const created = v.parse(v.array(JobDto), await res.json());
    expect(created).toHaveLength(2);
    expect(created[0]?.width).toBe(1344);
    expect(created[0]?.height).toBe(768);
    expect(created[0]?.status).toBe('queued');

    const listed = v.parse(v.array(JobDto), await (await fetch(url('/api/jobs'))).json());
    expect(listed.map((j) => j.id)).toEqual([created[1]?.id, created[0]?.id]);
  });

  it('gen_001_no_engine: 엔진이 내려가 있으면 503', async () => {
    const downEngine: ComfyPort = { ...engineOf('amd'), health: async () => ({ state: 'down', queue: 0 }) };
    const { server, url } = await startTestApp([downEngine]);
    servers.push(server);
    expect((await fetch(url(runPath('amd')), runBody('cat'))).status).toBe(503);
  });

  it('job_001_tick_and_error: tick()으로 진행 후 done이면 에셋 생성, 실패 엔진은 다른 작업에 영향 없음', async () => {
    const okEngine = engineOf('amd');
    const failEngine = engineOf('nvidia', { fail: true });
    const { server, store, url } = await startTestApp([okEngine, failEngine]);
    servers.push(server);

    await fetch(url(runPath('amd')), runBody('ok'));
    await fetch(url(runPath('nvidia')), runBody('fail'));

    await tick(store, [okEngine, failEngine]);
    await tick(store, [okEngine, failEngine]);
    await tick(store, [okEngine, failEngine]);

    const jobs = v.parse(v.array(JobDto), await (await fetch(url('/api/jobs'))).json());
    const okJob = jobs.find((j) => j.prompt === 'ok');
    const failJob = jobs.find((j) => j.prompt === 'fail');
    expect(okJob?.status).toBe('done');
    expect(okJob?.progress).toBe(1);
    expect(okJob?.assetIds).toHaveLength(1);
    expect(failJob?.status).toBe('failed');
    expect(failJob?.error).toBe('fake failure');
  });

  it('job_001_cancel: POST /api/jobs/:id/cancellations로 작업을 취소한다', async () => {
    const { server, url } = await startTestApp([engineOf('amd')]);
    servers.push(server);

    const [job] = v.parse(v.array(JobDto), await (await fetch(url(runPath('amd')), runBody('cancel me'))).json());

    const canceled = v.parse(
      JobDto,
      await (await fetch(url(`/api/jobs/${job?.id}/cancellations`), { method: 'POST' })).json(),
    );
    expect(canceled.status).toBe('canceled');
  });
});

describe('gal_001_and_gal_002', () => {
  it('gal_001_assets_and_gal_002_hide_restore: 에셋 조회, 파일, 즐겨찾기, 숨김/복구', async () => {
    const engine = engineOf('amd');
    const { server, store, url } = await startTestApp([engine]);
    servers.push(server);

    await fetch(url(runPath('amd')), runBody('sunset'));
    await tick(store, [engine]);
    await tick(store, [engine]);
    await tick(store, [engine]);

    const assets = v.parse(v.array(AssetListItemDto), await (await fetch(url('/api/assets'))).json());
    expect(assets).toHaveLength(1);
    const asset = assets[0];
    if (!asset) throw new Error('expected asset');

    const fileRes = await fetch(url(`/api/assets/${asset.id}/file`));
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await fileRes.arrayBuffer()).slice(0, 4)).toEqual(Uint8Array.from([137, 80, 78, 71]));

    const patched = v.parse(
      AssetDto,
      await (
        await fetch(url(`/api/assets/${asset.id}`), {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ favorite: true }),
        })
      ).json(),
    );
    expect(patched.favorite).toBe(true);

    const delRes = await fetch(url(`/api/assets/${asset.id}`), { method: 'DELETE' });
    expect(delRes.status).toBe(204);
    expect(await (await fetch(url('/api/assets'))).json()).toEqual([]);

    const restored = v.parse(
      AssetDto,
      await (await fetch(url(`/api/assets/${asset.id}/restoration`), { method: 'POST' })).json(),
    );
    expect(restored.id).toBe(asset.id);
    expect(await (await fetch(url('/api/assets'))).json()).toHaveLength(1);
  });
});
