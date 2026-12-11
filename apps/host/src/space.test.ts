import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createFakeComfy } from '@bitten/comfy';
import { SpaceDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssetTable, type ImageIo, sha256Hex } from './asset-table.ts';
import { createAssetService } from './assets.ts';
import { createFileBlobStore } from './blob-store.ts';
import { createEngineRegistry } from './engine-registry.ts';
import type { HttpError } from './errors.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';
import { createFileStore } from './store.ts';

const dirs: string[] = [];
const cleanups: Array<() => Promise<void> | void> = [];

function tmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-space-'));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (cleanups.length) await cleanups.pop()?.();
  while (dirs.length) {
    const d = dirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('host_003_space', () => {
  it('host_003_space_low_below_threshold: GET /api/space reports low=true below threshold and low=false above', async () => {
    const dir = tmpDir();
    const store = createFileStore(dir);
    cleanups.push(() => store.close());
    const engines = createEngineRegistry([createFakeComfy('local')]);

    let freeBytes = 1000;
    const spaceProbe: SpaceProbe = {
      statfs: async () => ({ total: 10_000, free: freeBytes }),
    };

    const server = createApp({ engines, store, spaceProbe, lowSpaceBytes: 2000 });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    cleanups.push(() => new Promise<void>((r) => server.close(() => r())));
    const addr = server.address() as { port: number };
    const url = `http://127.0.0.1:${addr.port}/api/space`;

    const lowRes = v.parse(SpaceDto, await (await fetch(url)).json());
    expect(lowRes.low).toBe(true);
    expect(lowRes.total).toBe(10_000);
    expect(lowRes.free).toBe(1000);

    freeBytes = 3000;
    const okRes = v.parse(SpaceDto, await (await fetch(url)).json());
    expect(okRes.low).toBe(false);
    expect(okRes.free).toBe(3000);
  });

  it('host_003_space_ensure_rejects_and_no_file_change: ensureSpace throws 507 space.insufficient before any file write', async () => {
    const dir = tmpDir();
    const probe: SpaceProbe = {
      statfs: async () => ({ total: 1000, free: 500 }),
    };

    async function guardedWrite(bytes: Uint8Array) {
      await ensureSpace(probe, bytes.length);
      writeFileSync(join(dir, 'output.bin'), bytes);
    }

    await expect(guardedWrite(new Uint8Array(600))).rejects.toMatchObject({
      status: 507,
      code: 'space.insufficient',
    } satisfies Partial<HttpError>);
    expect(readdirSync(dir)).toEqual([]);

    await guardedWrite(new Uint8Array(400));
    expect(readdirSync(dir)).toEqual(['output.bin']);
  });

  it('host_003_space_sum_by_location_and_backfill: sums asset sizes by location and backfills zero-size rows', async () => {
    const db = new DatabaseSync(':memory:');
    cleanups.push(() => db.close());
    const files = new Map<string, Uint8Array>();
    const images: ImageIo = {
      save: async (id, bytes) => void files.set(id, bytes),
      read: async (id) => files.get(id) ?? null,
      remove: async (id) => void files.delete(id),
    };
    const assets = createAssetTable(db, images);

    const base = { jobId: 'j1', prompt: 'p', model: 'm', seed: 1, width: 64, height: 64, mime: 'image/png' } as const;
    await assets.put(
      { ...base, id: 'a1', name: 'a1.png', createdAt: 1, location: 'library', favorite: false, tags: [] },
      new Uint8Array(120),
    );
    await assets.put(
      {
        ...base,
        id: 'a2',
        name: 'a2.png',
        createdAt: 2,
        location: 'trash',
        favorite: false,
        tags: [],
        trashedAt: 2,
      },
      new Uint8Array(340),
    );
    await assets.put(
      { ...base, id: 'a3', name: 'a3.png', createdAt: 3, location: 'vault', favorite: false, tags: [] },
      new Uint8Array(560),
    );

    // Simulate a legacy row with size = 0 on disk.
    files.set('legacy', new Uint8Array(780));
    db.prepare('INSERT INTO assets (id, created_at, location, size, data) VALUES (?, ?, ?, 0, ?)').run(
      'legacy',
      4,
      'library',
      JSON.stringify({
        id: 'legacy',
        kind: 'image',
        name: 'legacy.png',
        createdAt: 4,
        location: 'library',
        favorite: false,
        tags: [],
      }),
    );

    await assets.backfill();

    expect(assets.sumSizeByLocation()).toEqual({
      library: 120 + 780,
      trash: 340,
      vault: 560,
    });
    // 같은 한 번의 읽기로 sha256도 채운다(ETag 정본).
    expect(assets.get('legacy')?.sha256).toBe(sha256Hex(new Uint8Array(780)));
  });
});

describe('core_m2_space_gate', () => {
  it('core_m2_relocate_space_insufficient: rejects relocate to another volume with 507 and 0 file changes', async () => {
    const dir = tmpDir();
    const vaultDir = tmpDir();
    const store = createFileStore(dir);
    cleanups.push(() => store.close());
    const vaultStore = createFileBlobStore(vaultDir);

    const payload = new Uint8Array(600);
    await store.assets.put(
      {
        id: 'a1',
        jobId: 'j1',
        name: 'a1.png',
        prompt: 'test',
        model: 'm1',
        width: 64,
        height: 64,
        seed: 1,
        createdAt: 1,
        location: 'library',
        favorite: false,
        tags: [],
      },
      payload,
    );

    const spaceProbe: SpaceProbe = {
      statfs: async () => ({ total: 1000, free: 500 }),
    };
    const assets = createAssetService({
      store,
      stores: { vault: vaultStore },
      spaceProbe,
    });

    await expect(assets.relocate(['a1'], 'vault')).rejects.toMatchObject({
      status: 507,
      code: 'space.insufficient',
    } satisfies Partial<HttpError>);

    expect(readdirSync(vaultDir)).toEqual([]);
    expect(store.assets.get('a1')?.location).toBe('library');
    expect(store.assets.listPending()).toEqual([]);
  });

  it('core_m2_ensure_space_rejects_before_write: 공간이 모자라면 쓰기 전에 507로 거부하고 파일 변화 0', async () => {
    const modelDir = tmpDir();
    const probe: SpaceProbe = {
      statfs: async () => ({ total: 2000, free: 1000 }),
    };

    async function startLargeWrite(filename: string, bytes: Uint8Array) {
      await ensureSpace(probe, bytes.length);
      writeFileSync(join(modelDir, filename), bytes);
    }

    await expect(startLargeWrite('checkpoint.safetensors', new Uint8Array(1500))).rejects.toMatchObject({
      status: 507,
      code: 'space.insufficient',
    } satisfies Partial<HttpError>);

    expect(readdirSync(modelDir)).toEqual([]);
  });
});
