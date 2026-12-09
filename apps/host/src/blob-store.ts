import { mkdirSync, statfsSync, statSync } from 'node:fs';
import { access, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface BlobStat {
  size: number;
  dev?: number | bigint;
}

export interface BlobStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /**
   * 대상 저장소(또는 같은 저장소의 다른 키)로 이동한다.
   * 같은 볼륨이면 rename, 다른 볼륨이면 복사 + fsync + 원본 삭제.
   */
  move(fromKey: string, toKey: string, targetStore?: BlobStore): Promise<void>;
  remove(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  stat(key: string): Promise<BlobStat | null>;
}

export interface FileBlobStoreOptions {
  /** 다른 볼륨으로 복사하기 전 여유 공간을 확인하는 훅. 부족하면 예외를 던진다. */
  checkFreeSpace?: (requiredBytes: number, targetDir: string) => Promise<void> | void;
  /** 테스트/관측용: 실제 복사가 일어날 때 호출된다(같은 볼륨 rename이면 호출되지 않음). */
  onCopy?: (fromKey: string, toKey: string) => void;
}

export interface FileBlobStore extends BlobStore {
  readonly dir: string;
  resolvePath(key: string): string;
}

function defaultCheckFreeSpace(requiredBytes: number, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  const fsStats = statfsSync(targetDir);
  const available = BigInt(fsStats.bavail) * BigInt(fsStats.bsize);
  if (available < BigInt(requiredBytes)) {
    throw new Error(`insufficient disk space in ${targetDir}: need ${requiredBytes}, have ${available}`);
  }
}

async function copyWithFsync(srcPath: string, dstPath: string): Promise<void> {
  mkdirSync(dirname(dstPath), { recursive: true });
  const bytes = await readFile(srcPath);
  const handle = await open(dstPath, 'w');
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

function isFileBlobStore(store: BlobStore): store is FileBlobStore {
  return 'resolvePath' in store && typeof (store as FileBlobStore).resolvePath === 'function';
}

export function createFileBlobStore(dir: string, options: FileBlobStoreOptions = {}): FileBlobStore {
  mkdirSync(dir, { recursive: true });
  const checkFreeSpace = options.checkFreeSpace ?? defaultCheckFreeSpace;
  const resolvePath = (key: string): string => join(dir, `${key}.png`);

  const store: FileBlobStore = {
    dir,
    resolvePath,

    put: async (key, bytes) => {
      const target = resolvePath(key);
      mkdirSync(dirname(target), { recursive: true });
      const handle = await open(target, 'w');
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
    },

    get: async (key) => {
      try {
        return new Uint8Array(await readFile(resolvePath(key)));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw err;
      }
    },

    remove: async (key) => {
      await unlink(resolvePath(key)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
      });
    },

    exists: async (key) => {
      try {
        await access(resolvePath(key));
        return true;
      } catch {
        return false;
      }
    },

    stat: async (key) => {
      try {
        const s = await stat(resolvePath(key));
        return { size: s.size, dev: s.dev };
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw err;
      }
    },

    move: async (fromKey, toKey, targetStore) => {
      const srcPath = resolvePath(fromKey);
      const target = targetStore ?? store;

      if (isFileBlobStore(target)) {
        const dstPath = target.resolvePath(toKey);
        if (srcPath === dstPath) return;
        mkdirSync(dirname(dstPath), { recursive: true });

        const srcStat = statSync(srcPath);
        const dstDirStat = statSync(dirname(dstPath));
        if (srcStat.dev === dstDirStat.dev) {
          try {
            await rename(srcPath, dstPath);
            return;
          } catch (err) {
            if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
          }
        }

        await checkFreeSpace(srcStat.size, dirname(dstPath));
        options.onCopy?.(fromKey, toKey);
        await copyWithFsync(srcPath, dstPath);
        await unlink(srcPath);
        return;
      }

      const bytes = await store.get(fromKey);
      if (!bytes) throw new Error(`blob not found: ${fromKey}`);
      await checkFreeSpace(bytes.byteLength, dir);
      options.onCopy?.(fromKey, toKey);
      await target.put(toKey, bytes);
      await store.remove(fromKey);
    },
  };

  return store;
}

/** 테스트용 메모리 BlobStore. */
export function createMemoryBlobStore(): BlobStore {
  const map = new Map<string, Uint8Array>();
  return {
    put: async (key, bytes) => void map.set(key, new Uint8Array(bytes)),
    get: async (key) => map.get(key) ?? null,
    move: async (fromKey, toKey, targetStore) => {
      const bytes = map.get(fromKey);
      if (!bytes) throw new Error(`blob not found: ${fromKey}`);
      if (targetStore) {
        await targetStore.put(toKey, bytes);
      } else {
        map.set(toKey, bytes);
      }
      if (targetStore || fromKey !== toKey) {
        map.delete(fromKey);
      }
    },
    remove: async (key) => void map.delete(key),
    exists: async (key) => map.has(key),
    stat: async (key) => {
      const bytes = map.get(key);
      return bytes ? { size: bytes.byteLength } : null;
    },
  };
}
