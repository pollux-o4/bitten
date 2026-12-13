import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { API, EngineConfigDto, HealthDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import type { DevPlan } from './plan.ts';
import { createFileStore, createMemoryStore, type Store } from './store.ts';

const fakePort = (cfg: { id: string; label: string; url: string }): ComfyPort => ({
  ...createFakeComfy(cfg.id),
  label: cfg.label,
});

const cleanup: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanup.length > 0) {
    await cleanup.pop()?.();
  }
});

async function startHost(opts: { engines?: ComfyPort[]; store?: Store; devPlan?: DevPlan } = {}) {
  const store = opts.store ?? createMemoryStore();
  const engines = createEngineRegistry(opts.engines ?? [createFakeComfy('amd')]);
  const createdUrls = new Map<string, string>();
  const server = createApp({
    engines,
    store,
    ...(opts.devPlan ? { devPlan: opts.devPlan } : {}),
    createEngine: (cfg) => {
      createdUrls.set(cfg.id, cfg.url);
      return fakePort(cfg);
    },
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  cleanup.push(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  );
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    engines,
    store,
    createdUrls,
    call: (path: string, init?: RequestInit) => fetch(`${baseUrl}${path}`, init),
  };
}

describe('host_001_cors', () => {
  it.each([
    'http://localhost',
    'http://localhost:5173',
    'http://127.0.0.1',
    'http://127.0.0.1:7860',
    'http://100.64.0.12',
    'http://100.100.10.2:8080',
    'https://gpu-box.tail1234.ts.net',
    'https://gpu-box.ts.net:8443',
  ])('host_001_cors_allows: %s', async (origin) => {
    const { call } = await startHost();

    const preflight = await call(API.engines, { method: 'OPTIONS', headers: { Origin: origin } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(origin);
    expect(preflight.headers.get('vary')).toBe('Origin');
    expect(preflight.headers.get('access-control-allow-methods')).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(preflight.headers.get('access-control-allow-headers')).toBe('content-type');

    const res = await call(API.engines, { headers: { Origin: origin } });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    expect(res.headers.get('vary')).toBe('Origin');
  });

  it.each([
    'https://evil.com',
    'http://gpu-box.ts.net',
    'https://ts.net',
    'https://gpu-box.ts.net.evil.com',
    'http://100.999.0.1',
    'https://localhost:5173',
  ])('host_001_cors_rejects: %s', async (origin) => {
    const { call } = await startHost();

    const preflight = await call(API.engines, { method: 'OPTIONS', headers: { Origin: origin } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBeNull();

    const res = await call(API.engines, { headers: { Origin: origin } });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('lic_002_wiring', () => {
  it('lic_002_wiring: 페이월·무료면 두 번째 엔진 추가와 MCP가 402, 첫 엔진은 그대로', async () => {
    const { call } = await startHost({ devPlan: { tier: 'free', paywall: 'on' } });
    const add = await call(API.engines, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'B', url: 'http://100.64.1.5:8188' }),
    });
    expect(add.status).toBe(402);
    expect(await add.json()).toMatchObject({ code: 'plan.proRequired' });
    expect((await call(API.mcp, { method: 'POST' })).status).toBe(402);
  });
});

describe('lic_002_run_lock', () => {
  it('lic_002_run_lock: 구독이 끝나면 두 번째 엔진 실행은 402, 첫 엔진 실행은 그대로', async () => {
    const WF = { '9': { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'x' } } };
    const { call } = await startHost({
      engines: [
        createFakeComfy('a', { workflows: { 'w.json': WF } }),
        createFakeComfy('b', { workflows: { 'w.json': WF } }),
      ],
      devPlan: { tier: 'free', paywall: 'on' },
    });
    const run = (engine: string) =>
      call(API.workflowRun.replace(':workflowId', encodeURIComponent(`${engine}:w.json`)), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ count: 1 }),
      });
    expect((await run('b')).status).toBe(402);
    expect((await run('a')).status).toBe(200);
  });
});

describe('host_001_engines_crud', () => {
  it('host_001_engines_crud: 생성·목록·수정·삭제와 URL 정규화', async () => {
    const { call, engines, createdUrls } = await startHost();

    const initial = v.parse(v.array(EngineConfigDto), await (await call(API.engines)).json());
    expect(initial).toEqual([{ id: 'amd', label: 'amd', url: '' }]);

    const createRes = await call(API.engines, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Remote 4090', url: 'http://100.64.1.5:8188///' }),
    });
    expect(createRes.status).toBe(201);
    const created = v.parse(EngineConfigDto, await createRes.json());
    expect(created.id).toMatch(/^eng-[0-9a-f]{8}$/);
    expect(created).toEqual({
      id: created.id,
      label: 'Remote 4090',
      url: 'http://100.64.1.5:8188',
    });
    expect(createdUrls.get(created.id)).toBe('http://100.64.1.5:8188');
    expect(engines.list().map((e) => e.id)).toEqual(['amd', created.id]);

    const listed = v.parse(v.array(EngineConfigDto), await (await call(API.engines)).json());
    expect(listed).toEqual([
      { id: 'amd', label: 'amd', url: '' },
      { id: created.id, label: 'Remote 4090', url: 'http://100.64.1.5:8188' },
    ]);

    const health1 = v.parse(HealthDto, await (await call(API.health)).json());
    expect(health1.engines.map((e) => [e.id, e.label])).toEqual([
      ['amd', 'amd'],
      [created.id, 'Remote 4090'],
    ]);

    const patchRes = await call(`${API.engines}/${created.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Updated 4090', url: 'http://100.64.1.9:8188/' }),
    });
    expect(patchRes.status).toBe(200);
    const patched = v.parse(EngineConfigDto, await patchRes.json());
    expect(patched).toEqual({
      id: created.id,
      label: 'Updated 4090',
      url: 'http://100.64.1.9:8188',
    });
    expect(engines.list().map((e) => [e.id, e.label])).toEqual([
      ['amd', 'amd'],
      [created.id, 'Updated 4090'],
    ]);

    const delRes = await call(`${API.engines}/${created.id}`, { method: 'DELETE' });
    expect(delRes.status).toBe(204);
    expect(engines.list().map((e) => e.id)).toEqual(['amd']);

    const afterDel = v.parse(v.array(EngineConfigDto), await (await call(API.engines)).json());
    expect(afterDel).toEqual([{ id: 'amd', label: 'amd', url: '' }]);

    expect((await call(`${API.engines}/${created.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('host_001_engines_guards: 없는 엔진은 404, 잘못된 입력은 400', async () => {
    const { call } = await startHost();

    const patchMissing = await call(`${API.engines}/eng-missing`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Missing' }),
    });
    expect(patchMissing.status).toBe(404);

    const delMissing = await call(`${API.engines}/eng-missing`, { method: 'DELETE' });
    expect(delMissing.status).toBe(404);

    const badCreate = await call(API.engines, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Bad', url: 'ftp://127.0.0.1:8188' }),
    });
    expect(badCreate.status).toBe(400);
  });

  it('host_001_engines_persist: 재시작 후에도 SQLite에서 동적 엔진을 복원한다', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-engines-'));
    cleanup.push(() => rmSync(dir, { recursive: true, force: true }));

    const store1 = createFileStore(dir);
    const first = await startHost({ store: store1, engines: [createFakeComfy('amd')] });

    const c1 = (await (
      await first.call(API.engines, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: 'Node A', url: 'http://127.0.0.1:18188/' }),
      })
    ).json()) as EngineConfigDto;

    const c2 = (await (
      await first.call(API.engines, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: 'Node B', url: 'http://127.0.0.1:18189' }),
      })
    ).json()) as EngineConfigDto;

    await first.call(`${API.engines}/${c1.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Node A2' }),
    });
    await first.call(`${API.engines}/${c2.id}`, { method: 'DELETE' });
    store1.close();

    const store2 = createFileStore(dir);
    cleanup.push(() => store2.close());
    const second = await startHost({ store: store2, engines: [createFakeComfy('amd')] });

    const listed = v.parse(v.array(EngineConfigDto), await (await second.call(API.engines)).json());
    expect(listed).toEqual([
      { id: 'amd', label: 'amd', url: '' },
      { id: c1.id, label: 'Node A2', url: 'http://127.0.0.1:18188' },
    ]);

    const health = v.parse(HealthDto, await (await second.call(API.health)).json());
    expect(health.engines.map((e) => [e.id, e.label])).toEqual([
      ['amd', 'amd'],
      [c1.id, 'Node A2'],
    ]);
    expect(second.createdUrls.get(c1.id)).toBe('http://127.0.0.1:18188');

    // 같은 id의 고정 엔진이 이미 있으면 중복 추가하지 않는다.
    const dupEngines = [createFakeComfy('amd'), createFakeComfy(c1.id)];
    const third = await startHost({ store: store2, engines: dupEngines });
    expect(third.engines.list().map((e) => e.id)).toEqual(['amd', c1.id]);
    const listedThird = v.parse(v.array(EngineConfigDto), await (await third.call(API.engines)).json());
    expect(listedThird).toEqual([
      { id: 'amd', label: 'amd', url: '' },
      { id: c1.id, label: 'Node A2', url: 'http://127.0.0.1:18188' },
    ]);
  });
});

describe('host_004_same_instance', () => {
  const sameProcess = (port: ComfyPort): ComfyPort => ({
    ...port,
    health: async () => ({ state: 'up', queue: 0, instance: 'pc-a:8188' }),
  });

  it('host_004_rejects_same_comfy_under_another_address', async () => {
    const store = createMemoryStore();
    const server = createApp({
      engines: createEngineRegistry([sameProcess(createFakeComfy('amd'))]),
      store,
      createEngine: (cfg) => sameProcess(fakePort(cfg)),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanup.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const res = await fetch(`${base}/api/engines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'amd', url: 'http://100.64.1.5:18188' }),
    });

    expect(res.status).toBe(409);
    expect([...store.engines.list()]).toHaveLength(0);
    const health = (await (await fetch(`${base}/api/health`)).json()) as HealthDto;
    expect(health.engines[0]).not.toHaveProperty('instance');
  });
});
