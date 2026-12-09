import type { IncomingMessage } from 'node:http';
import { type AssetDto, type AssetLocation, type PatchAssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import type { BlobStore } from './blob-store.ts';
import { HttpError } from './jobs.ts';
import type { AssetRecord, Store } from './store.ts';
import { decrypt, encrypt, type VaultService } from './vault.ts';

const DAY_MS = 86_400_000;

function toDto(a: AssetRecord): AssetDto {
  const { sha256: _sha256, ...dto } = a;
  return dto;
}

export interface AssetServiceDeps {
  store: Store;
  vault?: VaultService;
  now?: () => number;
  /** 위치별 BlobStore 전략(예: vault는 별도 볼륨/폴더). 지정하지 않은 위치는 store 기본 이미지 저장소를 쓴다. */
  stores?: Partial<Record<AssetLocation, BlobStore>>;
}

export interface RelocateOptions {
  targetStore?: BlobStore;
  /** 테스트용 크래시 주입 훅: 대상 쓰기 완료 후, DB location 확정 직전에 호출된다. */
  onBeforeCommit?: (id: string) => void;
}

export interface AssetService {
  list(location?: AssetLocation, req?: IncomingMessage): AssetDto[];
  get(id: string, req?: IncomingMessage): AssetDto | undefined;
  /** 파일 바이트와 ETag(sha256). 없으면 404. 파일 응답은 이 정문만 지난다. */
  file(id: string, req?: IncomingMessage): Promise<{ bytes: Uint8Array; etag: string | undefined }>;
  /** 있으면 돌려주고 없으면 404(asset.notFound). */
  require(id: string, req?: IncomingMessage): AssetDto;
  patch(id: string, dto: PatchAssetDto): AssetDto;
  trash(ids: readonly string[]): void;
  restore(ids: readonly string[]): AssetDto[];
  relocate(ids: readonly string[], to: AssetLocation, options?: RelocateOptions): Promise<AssetDto[]>;
  recoverPending(): Promise<void>;
  vault(ids: readonly string[], req?: IncomingMessage): Promise<void>;
  unvault(ids: readonly string[], req?: IncomingMessage): Promise<void>;
  purge(ids: readonly string[]): Promise<void>;
  emptyTrash(): Promise<void>;
  purgeExpired(): Promise<void>;
  subscribe(fn: () => void): () => void;
  childrenCount(ids: readonly string[]): number;
}

/** GAL-001·002·003: 자산 수명주기(목록·수정·휴지통·복구·비밀 폴더·영구 삭제·만료 정리) 정문. */
export function createAssetService({ store, vault, now = Date.now, stores = {} }: AssetServiceDeps): AssetService {
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const fn of listeners) fn();
  };

  const storeFor = (location: AssetLocation): BlobStore | undefined => stores[location];

  const readFromStore = async (asset: AssetRecord): Promise<Uint8Array | null> => {
    const blobStore = storeFor(asset.location);
    if (blobStore) return blobStore.get(asset.id);
    return store.readImage(asset.id);
  };

  const removeFromStore = async (location: AssetLocation, id: string): Promise<void> => {
    const blobStore = storeFor(location);
    if (blobStore) {
      await blobStore.remove(id);
    } else {
      await store.assets.removeImage(id);
    }
  };

  const purge = async (ids: readonly string[]): Promise<void> => {
    const targets: AssetRecord[] = [];
    for (const id of ids) {
      const asset = store.assets.get(id);
      if (!asset) continue;
      if (asset.location !== 'trash') {
        throw new HttpError(409, 'asset is not in trash', 'asset.notInTrash');
      }
      targets.push(asset);
    }

    for (const asset of targets) {
      await removeFromStore(asset.location, asset.id);
      store.transaction(() => {
        store.assets.delete(asset.id);
        store.assets.clearSourceId(asset.id);
      });
    }
    if (targets.length > 0) notify();
  };

  const relocate = async (
    ids: readonly string[],
    to: AssetLocation,
    options: RelocateOptions = {},
  ): Promise<AssetDto[]> => {
    const targets = store.assets.listByIds(ids).filter((a) => a.location !== to);
    if (targets.length === 0) return [];

    const targetIds = targets.map((a) => a.id);
    const trashedAt = to === 'trash' ? now() : undefined;

    // ① 행에 pending_location 기록
    store.assets.setPendingLocation(targetIds, to);

    // ② Composite 일괄: 모든 대상에 쓰기(원본 유지)
    const written: Array<{ asset: AssetRecord; srcStore: BlobStore | undefined; dstStore: BlobStore | undefined }> = [];
    for (const asset of targets) {
      const srcStore = storeFor(asset.location);
      const dstStore = options.targetStore ?? storeFor(to);
      if (dstStore && dstStore !== srcStore) {
        const bytes = await readFromStore(asset);
        if (!bytes) throw new HttpError(404, 'asset not found', 'asset.notFound');
        await dstStore.put(asset.id, bytes);
      }
      written.push({ asset, srcStore, dstStore });
    }

    for (const { asset } of written) {
      options.onBeforeCommit?.(asset.id);
    }

    // ③ DB location 확정 및 pending_location 해제
    store.transaction(() => {
      for (const { asset } of written) {
        store.assets.commitLocation(asset.id, to, trashedAt);
      }
    });

    // ④ 원본 일괄 삭제
    for (const { asset, srcStore, dstStore } of written) {
      if (dstStore && dstStore !== srcStore) {
        await removeFromStore(asset.location, asset.id);
      }
    }

    notify();
    return store.assets.listByIds(targetIds).map(toDto);
  };

  const recoverPending = async (): Promise<void> => {
    const pending = store.assets.listPending();
    if (pending.length === 0) return;

    let changed = false;
    for (const { record, pendingLocation } of pending) {
      const srcStore = storeFor(record.location);
      const dstStore = storeFor(pendingLocation);
      const targetHasBlob = dstStore ? await dstStore.exists(record.id) : false;

      if (targetHasBlob || dstStore === srcStore) {
        const trashedAt = pendingLocation === 'trash' ? (record.trashedAt ?? now()) : undefined;
        store.assets.commitLocation(record.id, pendingLocation, trashedAt);
        if (dstStore && dstStore !== srcStore) {
          await removeFromStore(record.location, record.id);
        }
        changed = true;
      } else {
        store.assets.setPendingLocation([record.id], null);
        changed = true;
      }
    }
    if (changed) notify();
  };

  return {
    list: (location = 'library', req) => {
      if (location === 'vault' && !vault?.isUnlocked(req)) {
        throw new HttpError(404, 'vault locked', 'vault.locked');
      }
      return store.assets.list(location).map(toDto);
    },

    get: (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) return undefined;
      if (asset.location === 'vault' && !vault?.isUnlocked(req)) return undefined;
      return toDto(asset);
    },

    file: async (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) throw new HttpError(404, 'asset not found', 'asset.notFound');
      if (asset.location === 'vault') {
        if (!vault) throw new HttpError(404, 'vault locked', 'vault.locked');
        const dataKey = vault.getDataKey(req);
        const encrypted = await vault.blobs.read(id);
        if (!encrypted) throw new HttpError(404, 'asset not found', 'asset.notFound');
        return { bytes: decrypt(encrypted, dataKey), etag: asset.sha256 ? `"${asset.sha256}"` : undefined };
      }
      const bytes = await readFromStore(asset);
      if (!bytes) throw new HttpError(404, 'asset not found', 'asset.notFound');
      return { bytes, etag: asset.sha256 ? `"${asset.sha256}"` : undefined };
    },

    require: (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) throw new HttpError(404, 'asset not found', 'asset.notFound');
      if (asset.location === 'vault' && !vault?.isUnlocked(req)) {
        throw new HttpError(404, 'vault locked', 'vault.locked');
      }
      return toDto(asset);
    },

    patch: (id, dto) => {
      const updated = store.assets.patch(id, dto);
      if (!updated) throw new HttpError(404, 'asset not found', 'asset.notFound');
      notify();
      return toDto(updated);
    },

    trash: (ids) => {
      store.assets.setLocation(ids, 'trash', now());
      if (ids.length > 0) notify();
    },

    restore: (ids) => {
      const restored = store.transaction(() => {
        store.assets.setLocation(ids, 'library');
        return store.assets.listByIds(ids).map(toDto);
      });
      if (restored.length > 0) notify();
      return restored;
    },

    relocate,
    recoverPending,
    vault: async (ids, req) => {
      if (!vault) throw new HttpError(404, 'vault locked', 'vault.locked');
      const dataKey = vault.getDataKey(req);
      for (const id of ids) {
        const asset = store.assets.get(id);
        if (!asset || asset.location === 'vault') continue;
        const bytes = await store.readImage(id);
        if (!bytes) throw new HttpError(404, 'asset not found', 'asset.notFound');
        await vault.blobs.save(id, encrypt(bytes, dataKey));
        await store.assets.removeImage(id);
        store.assets.setLocation([id], 'vault');
      }
    },

    unvault: async (ids, req) => {
      if (!vault) throw new HttpError(404, 'vault locked', 'vault.locked');
      const dataKey = vault.getDataKey(req);
      for (const id of ids) {
        const asset = store.assets.get(id);
        if (asset?.location !== 'vault') continue;
        const encrypted = await vault.blobs.read(id);
        if (!encrypted) throw new HttpError(404, 'asset not found', 'asset.notFound');
        await store.saveImage(id, decrypt(encrypted, dataKey));
        await vault.blobs.remove(id);
        store.assets.setLocation([id], 'library');
      }
    },

    purge,

    emptyTrash: async () => {
      const ids = store.assets.list('trash').map((a) => a.id);
      if (ids.length > 0) await purge(ids);
    },

    purgeExpired: async () => {
      const cutoff = now() - TRASH_RETENTION_DAYS * DAY_MS;
      const ids = store.assets.listExpiredTrash(cutoff).map((a) => a.id);
      if (ids.length > 0) await purge(ids);
    },

    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    childrenCount: (ids) => {
      const idSet = new Set(ids);
      let count = 0;
      for (const loc of ['library', 'trash'] as const) {
        for (const a of store.assets.list(loc)) {
          if (a.sourceId && idSet.has(a.sourceId) && !idSet.has(a.id)) count += 1;
        }
      }
      return count;
    },
  };
}
