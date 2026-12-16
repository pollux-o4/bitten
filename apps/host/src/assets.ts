import type { IncomingMessage } from 'node:http';
import { type AssetDto, type AssetLocation, type PatchAssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import {
  createAssetBlobs,
  createRelocator,
  assetNotFound as notFound,
  type RelocateOptions,
  toDto,
} from './asset-relocate.ts';
import { sha256Hex } from './asset-table.ts';
import type { BlobStore } from './blob-store.ts';
import { HttpError } from './errors.ts';
import type { SpaceProbe } from './space.ts';
import type { AssetRecord, Store } from './store.ts';
import type { VaultService } from './vault.ts';

const DAY_MS = 86_400_000;

export interface AssetServiceDeps {
  store: Store;
  vault?: VaultService;
  now?: () => number;
  stores?: Partial<Record<AssetLocation, BlobStore>>;
  spaceProbe?: SpaceProbe;
  removeOriginal?: (asset: AssetRecord) => Promise<unknown>;
}

export interface AssetService {
  list(location?: AssetLocation, req?: IncomingMessage): AssetDto[];
  get(id: string, req?: IncomingMessage): AssetDto | undefined;
  open(id: string, req?: IncomingMessage): Promise<{ etag: string; read(): Promise<Uint8Array> }>;
  file(id: string, req?: IncomingMessage): Promise<{ bytes: Uint8Array; etag: string }>;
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
  const blobs = createAssetBlobs(store, stores, vault);
  const { relocate, recoverPending } = createRelocator({ store, blobs, now, spaceProbe, notify });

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
      await blobs.remove(asset.location, asset.id);
      store.transaction(() => {
        store.assets.delete(asset.id);
        store.assets.clearSourceId(asset.id);
      });
    }
    if (targets.length > 0) notify();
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
      // 304도 권한을 지나도록 읽기 전에 잠금 판정.
      const source = asset.location === 'vault' ? vault?.plain(req) : undefined;
      let bytes: Uint8Array | undefined;
      const read = async () => {
        bytes ??= (await (source ? source.get(id) : blobs.read(asset))) ?? undefined;
        if (!bytes) throw notFound();
        return bytes;
      };
      // 기록이 없는 옛 자산은 여기서 계산해 DB에 남긴다.
      let sha = asset.sha256;
      if (!sha) {
        sha = sha256Hex(await read());
        store.assets.setSha256(id, sha);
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
    vault: async (ids, req) => {
      if (!vault) throw locked();
      const moved = await relocate(ids, 'vault', { targetStore: vault.plain(req) });
      // 평문 누출 방지를 위해 원본도 지운다.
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
