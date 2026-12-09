import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createAssetService } from './assets.ts';
import { createFileBlobStore, createMemoryBlobStore } from './blob-store.ts';
import { createMemoryStore } from './store.ts';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function makeAsset(
  id: string,
  overrides: Partial<Parameters<ReturnType<typeof createMemoryStore>['assets']['put']>[0]> = {},
) {
  return {
    id,
    jobId: `job-${id}`,
    createdAt: 1000,
    location: 'library' as const,
    favorite: false,
    name: `${id}.png`,
    tags: [],
    prompt: 'a cat',
    model: 'sdxl.safetensors',
    width: 512,
    height: 512,
    seed: 1,
    ...overrides,
  };
}

describe('core_ asset storage & relocate', () => {
  it('core_ relocate round-trip preserves sha256 hash', async () => {
    const store = createMemoryStore();
    const libBlob = createMemoryBlobStore();
    const vaultBlob = createMemoryBlobStore();
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const expectedHash = sha256(bytes);

    await libBlob.put('a1', bytes);
    await store.assets.put(makeAsset('a1', { sha256: expectedHash }), bytes);

    const assets = createAssetService({
      store,
      now: () => 2000,
      stores: { library: libBlob, vault: vaultBlob },
    });

    await assets.relocate(['a1'], 'vault');
    expect(store.assets.get('a1')?.location).toBe('vault');
    expect(await libBlob.exists('a1')).toBe(false);
    expect(await vaultBlob.exists('a1')).toBe(true);
    const inVault = await vaultBlob.get('a1');
    expect(inVault ? sha256(inVault) : null).toBe(expectedHash);

    await assets.relocate(['a1'], 'library');
    expect(assets.get('a1')?.location).toBe('library');
    expect(await vaultBlob.exists('a1')).toBe(false);
    expect(await libBlob.exists('a1')).toBe(true);
    const backInLib = await libBlob.get('a1');
    expect(backInLib ? sha256(backInLib) : null).toBe(expectedHash);

    store.close();
  });

  it('core_ crash before commit recovers pending move consistently', async () => {
    const store = createMemoryStore();
    const libBlob = createMemoryBlobStore();
    const vaultBlob = createMemoryBlobStore();
    const bytes = new Uint8Array([9, 8, 7, 6]);

    await libBlob.put('a2', bytes);
    await store.assets.put(makeAsset('a2'));

    const assets = createAssetService({
      store,
      now: () => 3000,
      stores: { library: libBlob, vault: vaultBlob },
    });

    await expect(
      assets.relocate(['a2'], 'vault', {
        onBeforeCommit: () => {
          throw new Error('simulated crash');
        },
      }),
    ).rejects.toThrow('simulated crash');

    // 크래시 직후: DB는 아직 library, pending_location은 vault, 양쪽 볼륨에 파일 존재
    expect(assets.get('a2')?.location).toBe('library');
    expect(store.assets.listPending()).toHaveLength(1);
    expect(await vaultBlob.exists('a2')).toBe(true);

    // 재시작 복구
    await assets.recoverPending();
    expect(store.assets.get('a2')?.location).toBe('vault');
    expect(store.assets.listPending()).toHaveLength(0);
    expect(await libBlob.exists('a2')).toBe(false);
    expect(await vaultBlob.exists('a2')).toBe(true);

    store.close();
  });

  it('core_ same-volume file move performs zero copies', async () => {
    const root = makeTempDir('bitten-blob-');
    let copyCount = 0;
    const srcStore = createFileBlobStore(join(root, 'lib'), {
      onCopy: () => {
        copyCount += 1;
      },
    });
    const dstStore = createFileBlobStore(join(root, 'vault'), {
      onCopy: () => {
        copyCount += 1;
      },
    });

    const bytes = new Uint8Array([10, 20, 30, 40]);
    await srcStore.put('a3', bytes);
    await srcStore.move('a3', 'a3', dstStore);

    expect(copyCount).toBe(0);
    expect(await srcStore.exists('a3')).toBe(false);
    expect(await dstStore.exists('a3')).toBe(true);
    expect(await dstStore.get('a3')).toEqual(bytes);
  });

  it('core_ SSE emits assets event with empty body on asset change', async () => {
    const store = createMemoryStore();
    await store.assets.put(makeAsset('a4'));

    const server = createApp({
      store,
      engines: {
        list: () => [],
        get: () => undefined,
        put: () => {},
        remove: () => false,
      },
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('unexpected address');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const ac = new AbortController();
    const res = await fetch(`${baseUrl}/api/events`, { signal: ac.signal });
    const reader = res.body?.getReader();
    if (!reader) throw new Error('missing body');

    const decoder = new TextDecoder();
    let buffer = '';

    // 초기 jobs 이벤트 소비
    while (!buffer.includes('event: jobs')) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }

    // 자산 메타 변경 트리거
    const patchRes = await fetch(`${baseUrl}/api/assets/a4`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ favorite: true }),
    });
    expect(patchRes.status).toBe(200);

    while (!buffer.includes('event: assets\ndata: \n\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }

    expect(buffer).toContain('event: assets\ndata: \n\n');

    ac.abort();
    server.close();
    store.close();
  });
});
