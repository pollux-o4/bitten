import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createFakeComfy } from '@bitten/comfy';
import { AssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssetService } from './assets.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { type AssetRecord, createFileStore, createMemoryStore } from './store.ts';

const DAY_MS = 86_400_000;

const makeAsset = (id: string, overrides: Partial<AssetRecord> = {}): AssetRecord => ({
  id,
  jobId: `job-${id}`,
  prompt: 'p',
  model: 'z-image-turbo',
  width: 512,
  height: 512,
  seed: 1,
  createdAt: 100,
  favorite: false,
  location: 'library',
  ...overrides,
});

describe('GAL-001·002 자산 수명주기', () => {
  it('gal_001_migrates_hidden_column_losslessly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-migrate-'));
    const dbPath = join(dir, 'bitten.db');
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE jobs (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE assets (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL, data TEXT NOT NULL);
    `);
    legacyDb.prepare('INSERT INTO assets (id, created_at, hidden, data) VALUES (?, ?, ?, ?)').run(
      'lib1',
      10,
      0,
      JSON.stringify({
        id: 'lib1',
        jobId: 'j1',
        prompt: 'p',
        model: 'm',
        width: 1,
        height: 1,
        seed: 1,
        createdAt: 10,
        favorite: false,
        hidden: false,
      }),
    );
    legacyDb.prepare('INSERT INTO assets (id, created_at, hidden, data) VALUES (?, ?, ?, ?)').run(
      'tr1',
      20,
      1,
      JSON.stringify({
        id: 'tr1',
        jobId: 'j2',
        prompt: 'p',
        model: 'm',
        width: 1,
        height: 1,
        seed: 2,
        createdAt: 20,
        favorite: true,
        hidden: true,
      }),
    );
    legacyDb.close();

    const store = createFileStore(dir);
    const lib = store.listAssets('library');
    const trash = store.listAssets('trash');
    expect(lib.map((a) => a.id)).toEqual(['lib1']);
    expect(lib[0]?.location).toBe('library');
    expect((lib[0] as unknown as Record<string, unknown>).hidden).toBeUndefined();
    expect(trash.map((a) => a.id)).toEqual(['tr1']);
    expect(trash[0]?.location).toBe('trash');
    expect(typeof trash[0]?.trashedAt).toBe('number');
    expect(trash[0]?.favorite).toBe(true);
    // 이관 뒤에도 새 결과를 저장할 수 있어야 한다(옛 hidden NOT NULL 열 제거).
    store.saveAsset(makeAsset('new1'));
    expect(store.listAssets('library').map((a) => a.id)).toContain('new1');
    store.close();
    // 두 번째 시작에서 이관이 다시 돌지 않고 그대로 열린다.
    expect(
      createFileStore(dir)
        .listAssets('trash')
        .map((a) => a.id),
    ).toEqual(['tr1']);
  });

  it('gal_001_purge_tolerates_missing_file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-purge-'));
    const store = createFileStore(dir);
    store.saveAsset(makeAsset('gone', { location: 'trash', trashedAt: 1 }));
    await createAssetService({ store }).purge(['gone']);
    expect(store.getAsset('gone')).toBeUndefined();
    store.close();
  });

  it('gal_001_patch_updates_partially_without_overwriting', () => {
    const store = createMemoryStore();
    store.saveAsset(makeAsset('a1', { favorite: true, name: 'old', tags: ['x'] }));
    const svc = createAssetService({ store, now: () => 1000 });

    const patched = svc.patch('a1', { name: 'new' });
    expect(patched.name).toBe('new');
    expect(patched.favorite).toBe(true);
    expect(patched.tags).toEqual(['x']);
    store.close();
  });

  it('gal_002_trash_restore_purge_and_clear_child_sourceId', async () => {
    const store = createMemoryStore();
    store.saveAsset(makeAsset('parent'));
    store.saveAsset(makeAsset('child', { sourceId: 'parent' }));
    await store.saveImage('parent', Uint8Array.from([1, 2, 3]));

    let clock = 5000;
    const svc = createAssetService({ store, now: () => clock });

    // library 항목은 바로 purge 불가
    await expect(svc.purge(['parent'])).rejects.toThrow();

    // trash → restore 왕복
    svc.trash(['parent']);
    expect(svc.list('library').map((a) => a.id)).toEqual(['child']);
    expect(svc.list('trash').map((a) => a.id)).toEqual(['parent']);
    expect(svc.get('parent')?.trashedAt).toBe(5000);

    const restored = svc.restore(['parent']);
    expect(restored[0]?.location).toBe('library');
    expect(restored[0]?.trashedAt).toBeUndefined();

    // 다시 trash 후 purge → 파일 삭제 + 행 삭제 + 자식 sourceId 비움
    clock = 6000;
    svc.trash(['parent']);
    await svc.purge(['parent']);
    expect(svc.get('parent')).toBeUndefined();
    expect(await store.readImage('parent')).toBeNull();
    expect(svc.get('child')?.sourceId).toBeUndefined();
    store.close();
  });

  it('gal_002_keeps_row_when_removeImage_fails', async () => {
    const store = createMemoryStore();
    store.saveAsset(makeAsset('a1', { location: 'trash', trashedAt: 100 }));
    const failingStore = {
      ...store,
      removeImage: async () => {
        throw new Error('disk busy');
      },
    };
    const svc = createAssetService({ store: failingStore, now: () => 200 });

    await expect(svc.purge(['a1'])).rejects.toThrow('disk busy');
    expect(store.getAsset('a1')).toBeDefined();
    store.close();
  });

  it('gal_002_purgeExpired_removes_only_past_retention', async () => {
    const store = createMemoryStore();
    const base = 1_000_000_000;
    store.saveAsset(makeAsset('expired', { location: 'trash', trashedAt: base }));
    store.saveAsset(makeAsset('fresh', { location: 'trash', trashedAt: base + DAY_MS }));
    await store.saveImage('expired', Uint8Array.from([1]));
    await store.saveImage('fresh', Uint8Array.from([2]));

    const svc = createAssetService({
      store,
      now: () => base + TRASH_RETENTION_DAYS * DAY_MS,
    });
    await svc.purgeExpired();

    expect(store.getAsset('expired')).toBeUndefined();
    expect(await store.readImage('expired')).toBeNull();
    expect(store.getAsset('fresh')).toBeDefined();
    expect(await store.readImage('fresh')).toEqual(Uint8Array.from([2]));
    store.close();
  });

  it('gal_001_http_routes_and_cache_headers', async () => {
    const store = createMemoryStore();
    store.saveAsset(makeAsset('a1'));
    await store.saveImage('a1', Uint8Array.from([10, 20, 30]));
    const app = createApp({
      engines: createEngineRegistry([createFakeComfy('amd')]),
      store,
    }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => app.once('listening', resolve));
    const url = (p: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${p}`;

    try {
      const listRes = await fetch(url('/api/assets?location=library'));
      expect(v.parse(v.array(AssetDto), await listRes.json()).map((a) => a.id)).toEqual(['a1']);

      // batch trash
      const trashRes = await fetch(url('/api/assets/trash'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: ['a1'] }),
      });
      expect(trashRes.status).toBe(204);

      // 휴지통 항목도 /file 서빙 가능 + no-cache + ETag
      const fileRes = await fetch(url('/api/assets/a1/file'));
      expect(fileRes.status).toBe(200);
      expect(fileRes.headers.get('cache-control')).toBe('private, no-cache');
      expect(fileRes.headers.get('etag')).toMatch(/^"[a-f0-9]{64}"$/);
      // 같은 ETag로 다시 물으면 본문 없이 304
      const etag = fileRes.headers.get('etag') ?? '';
      expect((await fetch(url('/api/assets/a1/file'), { headers: { 'if-none-match': etag } })).status).toBe(304);
      // 없는 자산은 화면 문구용 코드와 함께 404
      const missing = await fetch(url('/api/assets/nope/file'));
      expect(missing.status).toBe(404);
      await expect(missing.json()).resolves.toMatchObject({ code: 'asset.notFound' });

      // empty-trash
      const emptyRes = await fetch(url('/api/assets/empty-trash'), { method: 'POST' });
      expect(emptyRes.status).toBe(204);
      await expect((await fetch(url('/api/assets?location=trash'))).json()).resolves.toEqual([]);
    } finally {
      app.close();
    }
  });
});
