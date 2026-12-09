import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createFakeComfy } from '@bitten/comfy';
import { SpaceDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssetTable, type ImageIo } from './asset-table.ts';
import { createEngineRegistry } from './engine-registry.ts';
import type { HttpError } from './jobs.ts';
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

    await assets.backfillSizes();

    expect(assets.sumSizeByLocation()).toEqual({
      library: 120 + 780,
      trash: 340,
      vault: 560,
    });
  });
});
