import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import type { HistoryItem } from '@bitten/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { createAssetService } from './assets.ts';
import { createComfyImporter, removeEngineOutput } from './comfy-import.ts';
import { createFileStore, createMemoryStore } from './store.ts';
import { createVaultService } from './vault.ts';

const dirs: string[] = [];
function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'bitten-gal005-'));
  dirs.push(d);
  return d;
}

afterEach(() => {
  while (dirs.length > 0) {
    const d = dirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('gal_005 ComfyUI output import', () => {
  it('gal_005_imports_external_result_once_and_skips_bitten_jobs', async () => {
    const store = createMemoryStore();
    const history: HistoryItem[] = [
      { promptId: 'bitten-p1', images: [{ filename: 'bitten.png', subfolder: '', type: 'output' }] },
      { promptId: 'ext-p1', images: [{ filename: 'ext1.png', subfolder: '', type: 'output' }] },
    ];
    store.saveJob({
      id: 'job-1',
      promptId: 'bitten-p1',
      engine: 'fake',
      status: 'done',
      progress: 1,
      createdAt: 1,
      seed: 1,
      assetIds: ['a-bitten'],
      prompt: '',
      model: 'z-image-turbo',
      aspect: '1:1',
      width: 1024,
      height: 1024,
      steps: 4,
    });

    const engine = createFakeComfy('fake', { history });
    const importer = createComfyImporter(store, { list: () => [engine] }, () => 1000);

    const first = await importer.tick();
    expect(first).toBe(1);
    const assets = store.assets.list('library');
    expect(assets).toHaveLength(1);
    expect(assets[0]?.origin).toBe('comfyui');
    expect(assets[0]?.jobId).toBe('ext-p1');

    // 같은 결과 재수신 시 0건
    const second = await importer.tick();
    expect(second).toBe(0);
    expect(store.assets.list('library')).toHaveLength(1);
    store.close();
  });

  it('gal_005_resumes_from_cursor_after_restart', async () => {
    const dir = tempDir();
    const history: HistoryItem[] = [
      { promptId: 'ext-1', images: [{ filename: 'a.png', subfolder: '', type: 'output' }] },
    ];
    const engine = createFakeComfy('fake', { history });

    const store1 = createFileStore(dir);
    const importer1 = createComfyImporter(store1, { list: () => [engine] }, () => 1000);
    expect(await importer1.tick()).toBe(1);
    store1.close();

    // 재시작 후 새 항목 추가(이전 항목은 커서로 건너뛰고 새 항목만 가져옴)
    const img2 = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const engine2 = {
      ...createFakeComfy('fake', {
        history: [...history, { promptId: 'ext-2', images: [{ filename: 'b.png', subfolder: '', type: 'output' }] }],
      }),
      image: async () => img2,
    };

    const store2 = createFileStore(dir);
    const importer2 = createComfyImporter(store2, { list: () => [engine2] }, () => 2000);
    expect(await importer2.tick()).toBe(1);
    expect(store2.assets.list('library')).toHaveLength(2);
    store2.close();
  });

  it('gal_005_remove_engine_output_only_for_comfyui_origin', async () => {
    const outDir = tempDir();
    const filePath = join(outDir, 'ext1.png');
    writeFileSync(filePath, 'png');

    const removedBitten = await removeEngineOutput({ origin: 'bitten', sourceId: 'ext1.png' }, [outDir]);
    expect(removedBitten).toBe(false);
    expect(existsSync(filePath)).toBe(true);

    const removedComfy = await removeEngineOutput({ origin: 'comfyui', sourceId: 'ext1.png' }, [outDir]);
    expect(removedComfy).toBe(true);
    expect(existsSync(filePath)).toBe(false);
  });

  it('gal_005_remove_engine_output_keeps_same_name_with_other_content', async () => {
    const a = tempDir();
    const b = tempDir();
    writeFileSync(join(a, 'x.png'), 'mine');
    writeFileSync(join(b, 'x.png'), 'other engine');
    const sha256 = createHash('sha256').update('mine').digest('hex');
    expect(await removeEngineOutput({ origin: 'comfyui', sourceId: 'x.png', sha256 }, [a, b])).toBe(true);
    expect(existsSync(join(a, 'x.png'))).toBe(false);
    expect(existsSync(join(b, 'x.png'))).toBe(true);
  });
});

describe('GAL-005 영구 삭제·비밀 폴더 이동은 ComfyUI 원본까지 지운다', () => {
  async function importOne(name: string) {
    const outDir = tempDir();
    const bytes = new TextEncoder().encode(`png-${name}`);
    writeFileSync(join(outDir, name), bytes);
    const store = createMemoryStore();
    const engine = {
      ...createFakeComfy('fake', {
        history: [{ promptId: `ext-${name}`, images: [{ filename: name, subfolder: '', type: 'output' }] }],
      }),
      image: async () => bytes,
    };
    expect(await createComfyImporter(store, { list: () => [engine] }).tick()).toBe(1);
    const [asset] = store.assets.list('library');
    if (!asset) throw new Error('import failed');
    return { store, outDir, asset, file: join(outDir, name) };
  }

  it('gal_005_purge_removes_engine_output', async () => {
    const { store, outDir, asset, file } = await importOne('purge.png');
    const svc = createAssetService({ store, removeOriginal: (a) => removeEngineOutput(a, [outDir]) });
    svc.trash([asset.id]);
    expect(existsSync(file)).toBe(true);
    await svc.purge([asset.id]);
    expect(existsSync(file)).toBe(false);
  });

  it('gal_005_vault_move_removes_engine_output', async () => {
    const { store, outDir, asset, file } = await importOne('vault.png');
    const vault = createVaultService({ store });
    vault.setup('1234', '123456');
    const req = { headers: { cookie: vault.unlock('1234').cookie.split(';')[0] } } as never;
    const svc = createAssetService({ store, vault, removeOriginal: (a) => removeEngineOutput(a, [outDir]) });
    await svc.vault([asset.id], req);
    expect(existsSync(file)).toBe(false);
    expect(store.assets.get(asset.id)?.location).toBe('vault');
  });
});

describe('GAL-005 출력 원본 삭제 경로 검사', () => {
  it('gal_005_remove_output_rejects_path_escape', async () => {
    const { removeEngineOutput } = await import('./comfy-import.ts');
    expect(await removeEngineOutput({ origin: 'comfyui', sourceId: '../../etc/passwd' }, ['/tmp/x/output'])).toBe(
      false,
    );
    expect(await removeEngineOutput({ origin: 'comfyui', sourceId: '/etc/passwd' }, ['/tmp/x/output'])).toBe(false);
  });
});
