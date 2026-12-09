import type { IncomingMessage } from 'node:http';
import { type AssetDto, type AssetLocation, type PatchAssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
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
  vault(ids: readonly string[], req?: IncomingMessage): Promise<void>;
  unvault(ids: readonly string[], req?: IncomingMessage): Promise<void>;
  purge(ids: readonly string[]): Promise<void>;
  emptyTrash(): Promise<void>;
  purgeExpired(): Promise<void>;
}

/** GAL-001·002·003: 자산 수명주기(목록·수정·휴지통·복구·비밀 폴더·영구 삭제·만료 정리) 정문. */
export function createAssetService({ store, vault, now = Date.now }: AssetServiceDeps): AssetService {
  const purge = async (ids: readonly string[]): Promise<void> => {
    const targets: string[] = [];
    for (const id of ids) {
      const asset = store.assets.get(id);
      if (!asset) continue;
      if (asset.location !== 'trash') {
        throw new HttpError(409, 'asset is not in trash', 'asset.notInTrash');
      }
      targets.push(id);
    }

    for (const id of targets) {
      await store.assets.removeImage(id);
      store.transaction(() => {
        store.assets.delete(id);
        store.assets.clearSourceId(id);
      });
    }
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
      const bytes = await store.readImage(id);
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
      return toDto(updated);
    },

    trash: (ids) => {
      store.assets.setLocation(ids, 'trash', now());
    },

    restore: (ids) =>
      store.transaction(() => {
        store.assets.setLocation(ids, 'library');
        return store.assets.listByIds(ids).map(toDto);
      }),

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
  };
}
