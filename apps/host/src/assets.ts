import {
  type AssetDto,
  type AssetLocation,
  type PatchAssetDto,
  TRASH_RETENTION_DAYS,
} from '@bitten/contracts';
import { HttpError } from './jobs.ts';
import type { AssetRecord, Store } from './store.ts';

const DAY_MS = 86_400_000;

function toDto(a: AssetRecord): AssetDto {
  const { sha256: _sha256, ...dto } = a;
  return dto;
}

export interface AssetServiceDeps {
  store: Store;
  now?: () => number;
}

export interface AssetService {
  list(location?: AssetLocation): AssetDto[];
  get(id: string): AssetDto | undefined;
  getSha256(id: string): string | undefined;
  patch(id: string, dto: PatchAssetDto): AssetDto;
  trash(ids: readonly string[]): void;
  restore(ids: readonly string[]): AssetDto[];
  purge(ids: readonly string[]): Promise<void>;
  emptyTrash(): Promise<void>;
  purgeExpired(): Promise<void>;
}

/** GAL-001·002: 자산 수명주기(목록·수정·휴지통·복구·영구 삭제·만료 정리) 정문. */
export function createAssetService({ store, now = Date.now }: AssetServiceDeps): AssetService {
  const purge = async (ids: readonly string[]): Promise<void> => {
    const targets: string[] = [];
    for (const id of ids) {
      const asset = store.getAsset(id);
      if (!asset) continue;
      if (asset.location !== 'trash') {
        throw new HttpError(409, 'asset is not in trash', 'asset.notInTrash');
      }
      targets.push(id);
    }

    for (const id of targets) {
      await store.removeImage(id);
      store.transaction(() => {
        store.deleteAsset(id);
        store.clearSourceId(id);
      });
    }
  };

  return {
    list: (location = 'library') => store.listAssets(location).map(toDto),

    get: (id) => {
      const asset = store.getAsset(id);
      return asset ? toDto(asset) : undefined;
    },

    getSha256: (id) => store.getAsset(id)?.sha256,

    patch: (id, dto) => {
      const updated = store.patchAsset(id, dto);
      if (!updated) throw new HttpError(404, 'asset not found', 'asset.notFound');
      return toDto(updated);
    },

    trash: (ids) => {
      const at = now();
      store.transaction(() => {
        for (const id of ids) {
          const asset = store.getAsset(id);
          if (!asset || asset.location === 'trash') continue;
          store.patchAsset(id, { location: 'trash', trashedAt: at });
        }
      });
    },

    restore: (ids) =>
      store.transaction(() => {
        const restored: AssetDto[] = [];
        for (const id of ids) {
          const asset = store.getAsset(id);
          if (!asset) continue;
          const updated =
            asset.location === 'library'
              ? asset
              : (store.patchAsset(id, { location: 'library', trashedAt: undefined }) ?? asset);
          restored.push(toDto(updated));
        }
        return restored;
      }),

    purge,

    emptyTrash: async () => {
      const ids = store.listAssets('trash').map((a) => a.id);
      if (ids.length > 0) await purge(ids);
    },

    purgeExpired: async () => {
      const cutoff = now() - TRASH_RETENTION_DAYS * DAY_MS;
      const ids = store.listExpiredTrash(cutoff).map((a) => a.id);
      if (ids.length > 0) await purge(ids);
    },
  };
}
