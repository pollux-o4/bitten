// goal-backup/m1 · BAK-001: 백업·되살리기·내보내기 테스트 (임시 폴더·임시 SQLite).
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readWorkflowFile } from '@bitten/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAssetService } from './assets.ts';
import { createBackup, exportAssets, previewBackup, readZip, restoreBackup } from './backup.ts';
import { HttpError } from './errors.ts';
import { createFileStore, type Store } from './store.ts';

// 최소 1x1 PNG (IHDR + IDAT + IEND)
const MINIMAL_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
  0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66,
  96, 130,
]);

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

describe('BAK-001 백업·되살리기·내보내기', () => {
  let dir1: string;
  let dir2: string;
  let store1: Store;
  let store2: Store;

  beforeEach(async () => {
    dir1 = await mkdtemp(join(tmpdir(), 'bitten-bak1-'));
    dir2 = await mkdtemp(join(tmpdir(), 'bitten-bak2-'));
    store1 = createFileStore(dir1);
    store2 = createFileStore(dir2);
  });

  afterEach(async () => {
    store1.close();
    store2.close();
    await rm(dir1, { recursive: true, force: true });
    await rm(dir2, { recursive: true, force: true });
  });

  it('bak_001_roundtrip_restores_hashes_meta_and_customs', async () => {
    const assets1 = createAssetService({ store: store1 });
    const assets2 = createAssetService({ store: store2 });

    await store1.assets.put(
      {
        id: 'a1',
        jobId: 'j1',
        favorite: false,
        sha256: sha256(MINIMAL_PNG),
        location: 'library',
        createdAt: 1700000000000,
        width: 1,
        height: 1,
        prompt: 'a cat',
        model: 'sdxl.safetensors',
        seed: 42,
      },
      MINIMAL_PNG,
    );
    store1.customs.save({
      id: 'c1',
      name: '내 커스텀',
      workflow: 'wf-1',
      exposed: [],
      values: {},
      createdAt: 1700000000000,
    });

    const { bytes, filename } = await createBackup({ store: store1, assets: assets1 }, { includeVault: false });
    expect(filename).toMatch(/^bitten-백업-\d{4}-\d{2}-\d{2}\.bitten$/);

    const preview = previewBackup(bytes);
    expect(preview.photos).toBe(1);
    expect(preview.customs).toBe(1);
    expect(preview.vaultPhotos).toBe(0);

    const res1 = await restoreBackup({ store: store2, assets: assets2 }, bytes, 'merge');
    expect(res1).toEqual({ added: 1, skipped: 0, customs: 1 });

    const restored = store2.assets.get('a1');
    expect(restored?.sha256).toBe(sha256(MINIMAL_PNG));
    expect(restored?.prompt).toBe('a cat');
    expect(store2.customs.get('c1')?.name).toBe('내 커스텀');

    // 두 번 되살려도 중복 0
    const res2 = await restoreBackup({ store: store2, assets: assets2 }, bytes, 'merge');
    expect(res2).toEqual({ added: 0, skipped: 1, customs: 0 });
    expect(store2.assets.list('library')).toHaveLength(1);
  });

  it('bak_001_rejects_corrupt_zip_without_changing_store', async () => {
    const assets2 = createAssetService({ store: store2 });
    const corrupt = new Uint8Array([1, 2, 3, 4, 5, 6]);
    expect(() => previewBackup(corrupt)).toThrow(HttpError);
    await expect(restoreBackup({ store: store2, assets: assets2 }, corrupt, 'merge')).rejects.toMatchObject({
      status: 400,
      code: 'backup.invalid',
    });
    expect(store2.assets.list('library')).toHaveLength(0);
  });

  it('bak_001_excludes_vault_by_default', async () => {
    const assets1 = createAssetService({ store: store1 });
    await store1.assets.put(
      {
        id: 'v1',
        jobId: 'j2',
        favorite: false,
        prompt: '',
        model: 'sdxl.safetensors',
        seed: 1,
        sha256: sha256(MINIMAL_PNG),
        location: 'vault',
        createdAt: 1700000000000,
        width: 1,
        height: 1,
      },
      MINIMAL_PNG,
    );
    const { bytes } = await createBackup({ store: store1, assets: assets1 }, { includeVault: false });
    const preview = previewBackup(bytes);
    expect(preview.photos).toBe(0);
    expect(preview.vaultPhotos).toBe(0);
  });

  it('bak_001_exported_png_contains_readable_workflow_chunk', async () => {
    const assets1 = createAssetService({ store: store1 });
    await store1.assets.put(
      {
        id: 'e1',
        jobId: 'j3',
        favorite: false,
        sha256: sha256(MINIMAL_PNG),
        location: 'library',
        createdAt: new Date('2026-12-09T10:30:00Z').getTime(),
        width: 1,
        height: 1,
        prompt: 'sunset',
        model: 'flux.safetensors',
        seed: 7,
      },
      MINIMAL_PNG,
    );

    const zipBytes = await exportAssets({ store: store1, assets: assets1 }, ['e1']);
    const entries = readZip(zipBytes);
    const entryName = [...entries.keys()][0] ?? '';
    expect(entryName).toMatch(/^2026-12 생성\/2026-12-09_\d{2}-\d{2}_flux\.safetensors\.png$/);

    const pngBytes = entries.get(entryName);
    expect(pngBytes).toBeDefined();
    if (!pngBytes) return;
    const wf = readWorkflowFile('export.png', pngBytes);
    expect(wf?.workflow).toMatchObject({ model: 'flux.safetensors', seed: 7 });
    expect(wf?.prompt).toMatchObject({ prompt: 'sunset' });
  });

  const seed = (store: Store, id: string, bytes: Uint8Array, createdAt = 1700000000000) =>
    store.assets.put(
      {
        id,
        jobId: 'j',
        favorite: false,
        sha256: sha256(bytes),
        location: 'library',
        createdAt,
        width: 1,
        height: 1,
        prompt: id,
        model: 'm',
        seed: 1,
      },
      bytes,
    );

  it('bak_001_replace_failure_keeps_existing_photos', async () => {
    const assets1 = createAssetService({ store: store1 });
    const assets2 = createAssetService({ store: store2 });
    await seed(store1, 'b1', MINIMAL_PNG);
    const { bytes } = await createBackup({ store: store1, assets: assets1 }, { includeVault: false });
    const other = new Uint8Array([...MINIMAL_PNG, 1]);
    await seed(store2, 'keep', other);
    // 가져오기 중 실패를 흉내: 사진 쓰기에서 예외
    const failing = {
      ...store2,
      assets: {
        ...store2.assets,
        put: async () => {
          throw new Error('disk');
        },
      },
    } as Store;
    await expect(restoreBackup({ store: failing, assets: assets2 }, bytes, 'replace')).rejects.toThrow('disk');
    expect(store2.assets.get('keep')?.location).toBe('library');
    expect(await store2.readImage('keep')).not.toBeNull();
    // 성공하면 기존 것은 영구 삭제되고 백업 것만 남는다
    await restoreBackup({ store: store2, assets: assets2 }, bytes, 'replace');
    expect(store2.assets.list('library').map((a) => a.prompt)).toEqual(['b1']);
    expect(await store2.readImage('keep')).toBeNull();
  });

  it('bak_001_export_same_minute_names_do_not_collide', async () => {
    const assets1 = createAssetService({ store: store1 });
    await seed(store1, 'x1', MINIMAL_PNG);
    await seed(store1, 'x2', new Uint8Array([...MINIMAL_PNG, 2]));
    const zip = await exportAssets({ store: store1, assets: assets1 }, ['x1', 'x2']);
    expect(readZip(zip).size).toBe(2);
  });

  it('core_m2_backup_and_restore_rejected_before_start_when_space_low', async () => {
    const assets1 = createAssetService({ store: store1 });
    await seed(store1, 'sp1', MINIMAL_PNG);
    const { bytes } = await createBackup({ store: store1, assets: assets1 }, { includeVault: false });
    const full = { statfs: async () => ({ total: 1000, free: 10 }) };
    await expect(
      createBackup({ store: store1, assets: assets1, spaceProbe: full }, { includeVault: false }),
    ).rejects.toMatchObject({ code: 'space.insufficient' });
    const assets2 = createAssetService({ store: store2 });
    await expect(
      restoreBackup({ store: store2, assets: assets2, spaceProbe: full }, bytes, 'merge'),
    ).rejects.toMatchObject({ code: 'space.insufficient' });
    expect(store2.assets.list('library')).toHaveLength(0);
  });
});
