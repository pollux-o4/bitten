import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { type AssetDto, type AssetLocation, type PatchAssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import type { BlobStore } from './blob-store.ts';
import { HttpError } from './jobs.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';
import type { AssetRecord, Store } from './store.ts';
import type { VaultService } from './vault.ts';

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
  spaceProbe?: SpaceProbe;
  /** GAL-005: 영구 삭제·비밀 폴더 이동 시 ComfyUI `output/` 원본 제거. */
  removeOriginal?: (asset: AssetRecord) => Promise<unknown>;
}

interface RelocateOptions {
  /** 위치 기본 저장소 대신 읽을 저장소(예: 해제된 비밀 폴더의 평문 시점). */
  sourceStore?: BlobStore;
  targetStore?: BlobStore;
  /** 테스트용 크래시 주입 훅: 대상 쓰기 완료 후, DB location 확정 직전에 호출된다. */
  onBeforeCommit?: (id: string) => void;
}

export interface AssetService {
  list(location?: AssetLocation, req?: IncomingMessage): AssetDto[];
  get(id: string, req?: IncomingMessage): AssetDto | undefined;
  /**
   * 파일 정문: 권한(비밀 폴더 잠금)·존재를 판정하고 ETag(sha256)를 즉시, 바이트는 필요할 때 읽는다.
   * 304 응답은 디스크를 읽지 않는다. 파일 응답은 이 정문만 지난다.
   */
  open(id: string, req?: IncomingMessage): Promise<{ etag: string; read(): Promise<Uint8Array> }>;
  /** open + read. 없으면 404. */
  file(id: string, req?: IncomingMessage): Promise<{ bytes: Uint8Array; etag: string }>;
  /** 있으면 돌려주고 없으면 404(asset.notFound). */
  require(id: string, req?: IncomingMessage): AssetDto;
  patch(id: string, dto: PatchAssetDto, req?: IncomingMessage): AssetDto;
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
export function createAssetService({
  store,
  vault,
  now = Date.now,
  stores = {},
  spaceProbe,
  removeOriginal = async () => {},
}: AssetServiceDeps): AssetService {
  const listeners = new Set<() => void>();
  // 잠금 거부 정본: 잠긴 비밀 폴더는 '없음'(404)과 구별되지 않게 답한다.
  const locked = () => new HttpError(404, 'vault locked', 'vault.locked');
  const notFound = (): HttpError => new HttpError(404, 'asset not found', 'asset.notFound');
  /** 자산 id → 계산한 sha256(기록이 없는 옛 자산만). */
  const hashed = new Map<string, string>();
  const assertOpen = (location: AssetLocation | undefined, req?: IncomingMessage) => {
    if (location === 'vault' && !vault?.isUnlocked(req)) throw locked();
  };
  const idsIn = (ids: readonly string[], from: readonly AssetLocation[]): string[] =>
    store.assets
      .listByIds(ids)
      .filter((a) => from.includes(a.location))
      .map((a) => a.id);
  const notify = () => {
    for (const fn of listeners) fn();
  };

  // 비밀 폴더 행의 원본은 암호문 저장소: 영구 삭제·복구가 같은 길로 지운다.
  const storeFor = (location: AssetLocation): BlobStore | undefined =>
    stores[location] ?? (location === 'vault' ? vault?.blobs : undefined);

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
      await removeOriginal(asset);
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

    if (spaceProbe) {
      let requiredBytes = 0;
      for (const asset of targets) {
        const srcStore = storeFor(asset.location);
        const dstStore = options.targetStore ?? storeFor(to);
        if (dstStore && dstStore !== srcStore) {
          const bytes = options.sourceStore ? await options.sourceStore.get(asset.id) : await readFromStore(asset);
          requiredBytes += bytes?.length ?? 0;
        }
      }
      await ensureSpace(spaceProbe, requiredBytes);
    }

    const targetIds = targets.map((a) => a.id);
    const trashedAt = to === 'trash' ? now() : undefined;

    // ① 행에 pending_location 기록
    store.assets.setPendingLocation(targetIds, to);

    // ② Composite 일괄: 모든 대상에 쓰기(원본 유지). 쓰기 중 실패하면 기록과 쓴 것을 되돌린다.
    const written: Array<{ asset: AssetRecord; srcStore: BlobStore | undefined; dstStore: BlobStore | undefined }> = [];
    try {
      for (const asset of targets) {
        const srcStore = storeFor(asset.location);
        const dstStore = options.targetStore ?? storeFor(to);
        if (dstStore && dstStore !== srcStore) {
          const bytes = options.sourceStore ? await options.sourceStore.get(asset.id) : await readFromStore(asset);
          if (!bytes) throw notFound();
          await dstStore.put(asset.id, bytes);
        }
        written.push({ asset, srcStore, dstStore });
      }
    } catch (err) {
      for (const { asset, srcStore, dstStore } of written) {
        if (dstStore && dstStore !== srcStore) await dstStore.remove(asset.id);
      }
      store.assets.setPendingLocation(targetIds, null);
      throw err;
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

  const service: AssetService = {
    list: (location = 'library', req) => {
      assertOpen(location, req);
      return store.assets.list(location).map(toDto);
    },

    get: (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) return undefined;
      if (asset.location === 'vault' && !vault?.isUnlocked(req)) return undefined;
      return toDto(asset);
    },

    open: async (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) throw notFound();
      if (asset.location === 'vault' && !vault) throw locked();
      // 잠금 판정은 읽기 전에(plain이 잠겨 있으면 던진다): 304도 권한을 지난다.
      const source = asset.location === 'vault' ? vault?.plain(req) : undefined;
      let bytes: Uint8Array | undefined;
      const read = async () => {
        bytes ??= (await (source ? source.get(id) : readFromStore(asset))) ?? undefined;
        if (!bytes) throw notFound();
        return bytes;
      };
      // 자산 바이트는 바뀌지 않는다: 기록이 없는 옛 자산은 한 번만 해시해 기억한다(요청마다 O(파일 크기) 방지).
      let sha = asset.sha256 || hashed.get(id);
      if (!sha) {
        sha = createHash('sha256')
          .update(await read())
          .digest('hex');
        hashed.set(id, sha);
      }
      return { etag: `"${sha}"`, read };
    },

    file: async (id, req) => {
      const { etag, read } = await service.open(id, req);
      return { bytes: await read(), etag };
    },

    require: (id, req) => {
      const asset = store.assets.get(id);
      if (!asset) throw notFound();
      assertOpen(asset.location, req);
      return toDto(asset);
    },

    patch: (id, dto, req) => {
      const current = store.assets.get(id);
      assertOpen(current?.location, req);
      const updated = store.assets.patch(id, dto);
      if (!updated) throw notFound();
      notify();
      return toDto(updated);
    },

    trash: (ids) => {
      // 비밀 폴더 항목은 vault/unvault로만 움직인다(잠긴 사진이 휴지통·갤러리에 새지 않게).
      const movable = idsIn(ids, ['library']);
      store.assets.setLocation(movable, 'trash', now());
      if (movable.length > 0) notify();
    },

    restore: (ids) => {
      const movable = idsIn(ids, ['trash']);
      const restored = store.transaction(() => {
        store.assets.setLocation(movable, 'library');
        return store.assets.listByIds(movable).map(toDto);
      });
      if (restored.length > 0) notify();
      return restored;
    },

    relocate,
    recoverPending,
    // 비밀 폴더 이동도 안전 이동 하나로: 대상/원본 저장소만 암호화 Decorator로 바꿔 끼운다.
    vault: async (ids, req) => {
      if (!vault) throw locked();
      const moved = await relocate(ids, 'vault', { targetStore: vault.plain(req) });
      // 비밀 폴더로 옮긴 사진은 ComfyUI 폴더에 평문으로 남지 않게 원본도 지운다(m3 누출 방지).
      for (const dto of moved) {
        const asset = store.assets.get(dto.id);
        if (asset) await removeOriginal(asset);
      }
    },

    unvault: async (ids, req) => {
      if (!vault) throw locked();
      await relocate(ids, 'library', { sourceStore: vault.plain(req) });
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

    childrenCount: (ids) => store.assets.countChildren(ids),
  };
  return service;
}
