import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { HealthDto, ModelDto, ModelFilePageDto, ModelKindDto, StorageDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

const app = createApp({
  engines: createEngineRegistry([createFakeComfy('amd')]),
  store: createMemoryStore(),
  memory: () => ({ total: 32 * 2 ** 30, free: 8 * 2 ** 30 }),
}).listen(0, '127.0.0.1');
afterAll(() => app.close());
const url = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;

describe('host_001_routes', () => {
  it('host_001_health: GET /api/health는 엔진 상태를 contracts 형식으로 준다', async () => {
    const body = await (await fetch(url('/api/health?x=1'))).json();
    const parsed = v.parse(HealthDto, body);
    expect(parsed.ok).toBe(true);
    expect(parsed.engines).toEqual([
      { id: 'amd', label: 'amd', state: 'up', device: 'fake', queue: 0, vram: { used: 6.2, total: 16 } },
    ]);
    expect(parsed.ram).toEqual({ used: 24, total: 32 });
  });

  it('host_003_route: 요약·종류·파일 쪽이 같은 계약으로 응답한다', async () => {
    const parsed = v.parse(StorageDto, await (await fetch(url('/api/storage'))).json());
    expect(parsed).toEqual({ disks: [], roots: [], files: 0, bytes: 0, unknown: 0, unreadable: [], truncated: false });
    expect(v.parse(v.array(ModelKindDto), await (await fetch(url('/api/model-kinds'))).json())).toEqual([]);
    const page = v.parse(ModelFilePageDto, await (await fetch(url('/api/model-files?limit=999&offset=-3'))).json());
    expect(page).toEqual({ items: [], dirs: [], total: 0, offset: 0, limit: 200 });
  });

  it('host_001_models: GET /api/models는 엔진 모델 합집합을 준다', async () => {
    const body = await (await fetch(url('/api/models'))).json();
    const parsed = v.parse(v.array(ModelDto), body);
    expect(parsed).toEqual([{ id: 'z-image-turbo', label: 'Z-Image Turbo', steps: 8 }]);
  });

  it('gal_001_path: 경로 조작 id는 라우트에 매칭되지 않는다', async () => {
    expect((await fetch(url('/api/assets/..%2F..%2Fetc/file'))).status).toBe(404);
  });

  it('없는 경로·메서드는 404', async () => {
    expect((await fetch(url('/api/nope'))).status).toBe(404);
    expect((await fetch(url('/api/health'), { method: 'POST' })).status).toBe(404);
  });
});
