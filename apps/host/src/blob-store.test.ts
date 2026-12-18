import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFileBlobStore, createMemoryBlobStore, encryptedBlobStore } from './blob-store.ts';

const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'bitten-blob-'));
  dirs.push(d);
  return d;
};

afterEach(() => {
  while (dirs.length) {
    const d = dirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('gal_003_blob_store', () => {
  it('gal_003_file_store_put_get_exists_stat_remove', async () => {
    const store = createFileBlobStore(tempDir());
    const data = new Uint8Array([1, 2, 3, 4]);

    expect(await store.exists('a')).toBe(false);
    expect(await store.get('a')).toBeNull();
    expect(await store.stat('a')).toBeNull();
    await expect(store.remove('missing')).resolves.toBeUndefined();

    await store.put('nested/a', data);
    expect(await store.exists('nested/a')).toBe(true);
    expect(await store.get('nested/a')).toEqual(data);
    expect((await store.stat('nested/a'))?.size).toBe(4);

    await store.remove('nested/a');
    expect(await store.exists('nested/a')).toBe(false);
  });

  it('gal_003_file_store_move_within_and_across_stores', async () => {
    const dirA = tempDir();
    const dirB = tempDir();
    const onCopy = vi.fn();
    const storeA = createFileBlobStore(dirA, { onCopy, ext: '.bin' });
    const storeB = createFileBlobStore(dirB, { ext: '.bin' });
    const mem = createMemoryBlobStore();
    const data = new Uint8Array([9, 8, 7]);

    await storeA.put('k1', data);
    // Same path is a no-op
    await storeA.move('k1', 'k1');
    expect(await storeA.exists('k1')).toBe(true);

    // Rename within same FileBlobStore
    await storeA.move('k1', 'k2');
    expect(await storeA.exists('k1')).toBe(false);
    expect(await storeA.get('k2')).toEqual(data);

    // Move to another FileBlobStore
    await storeA.move('k2', 'k3', storeB);
    expect(await storeA.exists('k2')).toBe(false);
    expect(await storeB.get('k3')).toEqual(data);

    // Move from FileBlobStore to non-file BlobStore (memory)
    await storeA.put('k4', data);
    await storeA.move('k4', 'm1', mem);
    expect(onCopy).toHaveBeenCalledWith('k4', 'm1');
    expect(await storeA.exists('k4')).toBe(false);
    expect(await mem.get('m1')).toEqual(data);

    // Missing source throws when moving to non-file store
    await expect(storeA.move('nope', 'm2', mem)).rejects.toThrow('blob not found: nope');
  });

  it('gal_003_file_store_check_free_space_failure', async () => {
    const store = createFileBlobStore(tempDir(), {
      checkFreeSpace: () => {
        throw new Error('no space');
      },
    });
    const mem = createMemoryBlobStore();
    await store.put('k1', new Uint8Array([1, 2]));
    await expect(store.move('k1', 'm1', mem)).rejects.toThrow('no space');
  });

  it('gal_003_memory_store_lifecycle_and_move', async () => {
    const memA = createMemoryBlobStore();
    const memB = createMemoryBlobStore();
    const data = new Uint8Array([5, 6]);

    expect(await memA.exists('x')).toBe(false);
    expect(await memA.get('x')).toBeNull();
    expect(await memA.stat('x')).toBeNull();

    await memA.put('x', data);
    expect(await memA.exists('x')).toBe(true);
    expect(await memA.stat('x')).toEqual({ size: 2 });

    // Move to same key keeps it
    await memA.move('x', 'x');
    expect(await memA.exists('x')).toBe(true);

    // Move to different key removes old key
    await memA.move('x', 'y');
    expect(await memA.exists('x')).toBe(false);
    expect(await memA.get('y')).toEqual(data);

    // Move to another store
    await memA.move('y', 'z', memB);
    expect(await memA.exists('y')).toBe(false);
    expect(await memB.get('z')).toEqual(data);

    await expect(memA.move('missing', 'w')).rejects.toThrow('blob not found: missing');

    await memB.remove('z');
    expect(await memB.exists('z')).toBe(false);
  });

  it('gal_003_encrypted_store_seals_opens_and_rejects_move', async () => {
    const inner = createMemoryBlobStore();
    const enc = encryptedBlobStore(
      inner,
      (b) => b.map((x) => x ^ 0xff),
      (b) => b.map((x) => x ^ 0xff),
    );

    const plain = new Uint8Array([10, 20, 30]);
    await enc.put('secret', plain);
    expect(await inner.get('secret')).toEqual(new Uint8Array([245, 235, 225]));
    expect(await enc.get('secret')).toEqual(plain);
    expect(await enc.get('missing')).toBeNull();
    await expect(enc.move('secret', 'other')).rejects.toThrow('encrypted store does not support move');
  });
});
