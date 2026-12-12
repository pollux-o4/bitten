import { mkdirSync, statSync } from 'node:fs';
import { access, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readDisk } from './disk.ts';

interface BlobStat {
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
  /** 파일 확장자(기본 .png). 암호문 저장소는 .bin. */
  ext?: string;
}

export interface FileBlobStore extends BlobStore {
  readonly dir: string;
  resolvePath(key: string): string;
}

async function defaultCheckFreeSpace(requiredBytes: number, targetDir: string): Promise<void> {
  mkdirSync(targetDir, { recursive: true });
  const { free } = await readDisk(targetDir);
  if (free < requiredBytes) {
    throw new Error(`insufficient disk space in ${targetDir}: need ${requiredBytes}, have ${free}`);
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
  const resolvePath = (key: string): string => join(dir, `${key}${options.ext ?? '.png'}`);

  // 파일 저장소 사이 이동: 같은 장치면 rename, 아니면 공간 확인 후 복사·삭제.
  const moveFile = async (fromKey: string, toKey: string, srcPath: string, dstPath: string): Promise<void> => {
    if (srcPath === dstPath) return;
    mkdirSync(dirname(dstPath), { recursive: true });
    const srcStat = statSync(srcPath);
    if (srcStat.dev === statSync(dirname(dstPath)).dev && (await tryRename(srcPath, dstPath))) return;
    await checkFreeSpace(srcStat.size, dirname(dstPath));
    options.onCopy?.(fromKey, toKey);
    await copyWithFsync(srcPath, dstPath);
    await unlink(srcPath);
  };

  const store: FileBlobStore = {
    dir,
    resolvePath,

    put: async (key, bytes) => {
      // 임시 파일에 쓰고 fsync 후 rename: 중간 크래시가 반쪽 파일을 '완료'로 남기지 않는다(recoverPending 전제).
      const target = resolvePath(key);
      mkdirSync(dirname(target), { recursive: true });
      const tmp = `${target}.tmp`;
      const handle = await open(tmp, 'w');
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(tmp, target);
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

      if (isFileBlobStore(target)) return moveFile(fromKey, toKey, srcPath, target.resolvePath(toKey));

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

// 장치가 달라(EXDEV) 못 옮기면 false.
async function tryRename(srcPath: string, dstPath: string): Promise<boolean> {
  try {
    await rename(srcPath, dstPath);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    return false;
  }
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

/** GAL-003 Decorator: 읽을 때 풀고 쓸 때 잠그는 BlobStore. 키는 해제된 세션에서만 얻는다. */
export function encryptedBlobStore(
  inner: BlobStore,
  seal: (bytes: Uint8Array) => Uint8Array,
  open: (bytes: Uint8Array) => Uint8Array,
): BlobStore {
  return {
    ...inner,
    put: (key, bytes) => inner.put(key, seal(bytes)),
    // 암호문을 그대로 다른 저장소로 옮기면 평문 저장소가 깨진다: 이동은 relocate(get→put)로만.
    move: () => Promise.reject(new Error('encrypted store does not support move; use relocate')),
    get: async (key) => {
      const bytes = await inner.get(key);
      return bytes ? open(bytes) : null;
    },
  };
}
