import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { AssetDto, JobDto } from '@bitten/contracts';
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

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length > 0) servers.pop()?.close();
});

describe('gen_001_and_job_001', () => {
  it('gen_001_submit: POST /api/jobs는 count만큼 작업을 만들고 즉시 GET /api/jobs에 보인다', async () => {
    const { server, url } = await startTestApp([createFakeComfy('amd')]);
    servers.push(server);

    const res = await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'a cat', model: 'z-image-turbo', aspect: '16:9', count: 2, seed: 42 }),
    });
    expect(res.status).toBe(200);
    const created = v.parse(v.array(JobDto), await res.json());
    expect(created).toHaveLength(2);
    expect(created[0]?.width).toBe(1344);
    expect(created[0]?.height).toBe(768);
    expect(created[0]?.status).toBe('queued');

    const listed = v.parse(v.array(JobDto), await (await fetch(url('/api/jobs'))).json());
    expect(listed.map((j) => j.id)).toEqual([created[1]?.id, created[0]?.id]);
  });

  it('gen_001_validation: 잘못된 본문이나 알 수 없는 모델은 400, 가용 엔진 없으면 503', async () => {
    const downEngine: ComfyPort = {
      ...createFakeComfy('amd'),
      health: async () => ({ state: 'down', queue: 0 }),
    };
    const { server, url } = await startTestApp([downEngine]);
    servers.push(server);

    const badBody = await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: '', model: 'z-image-turbo', aspect: '1:1' }),
    });
    expect(badBody.status).toBe(400);

    const badModel = await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'cat', model: 'nope', aspect: '1:1' }),
    });
    expect(badModel.status).toBe(400);

    const noEngine = await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'cat', model: 'z-image-turbo', aspect: '1:1' }),
    });
    expect(noEngine.status).toBe(503);
  });

  it('job_001_tick_and_error: tick()으로 진행 후 done이면 에셋 생성, 실패 엔진은 다른 작업에 영향 없음', async () => {
    const okEngine = createFakeComfy('amd');
    const failEngine = createFakeComfy('nvidia', { fail: true });
    const { server, store, url } = await startTestApp([okEngine, failEngine]);
    servers.push(server);

    await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'ok', model: 'z-image-turbo', aspect: '1:1', engine: 'amd' }),
    });
    await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'fail', model: 'z-image-turbo', aspect: '1:1', engine: 'nvidia' }),
    });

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

  it('job_001_cancel: POST /api/jobs/:id/cancel로 작업을 취소한다', async () => {
    const { server, url } = await startTestApp([createFakeComfy('amd')]);
    servers.push(server);

    const [job] = v.parse(
      v.array(JobDto),
      await (
        await fetch(url('/api/jobs'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ prompt: 'cancel me', model: 'z-image-turbo', aspect: '1:1' }),
        })
      ).json(),
    );

    const canceled = v.parse(
      JobDto,
      await (await fetch(url(`/api/jobs/${job?.id}/cancel`), { method: 'POST' })).json(),
    );
    expect(canceled.status).toBe('canceled');
  });
});

describe('gal_001_and_gal_002', () => {
  it('gal_001_assets_and_gal_002_hide_restore: 에셋 조회, 파일, 즐겨찾기, 숨김/복구', async () => {
    const engine = createFakeComfy('amd');
    const { server, store, url } = await startTestApp([engine]);
    servers.push(server);

    await fetch(url('/api/jobs'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'sunset', model: 'z-image-turbo', aspect: '1:1', seed: 7 }),
    });
    await tick(store, [engine]);
    await tick(store, [engine]);
    await tick(store, [engine]);

    const assets = v.parse(v.array(AssetDto), await (await fetch(url('/api/assets'))).json());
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
      await (await fetch(url(`/api/assets/${asset.id}/restore`), { method: 'POST' })).json(),
    );
    expect(restored.id).toBe(asset.id);
    expect(await (await fetch(url('/api/assets'))).json()).toHaveLength(1);
  });
});
