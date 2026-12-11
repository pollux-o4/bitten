// GAL-002·003: 자산 파일의 위치별 저장소와 안전 이동(기록 → 쓰기 → 확정 → 원본 삭제, 중단되면 이어서 정리).
import type { AssetDto, AssetLocation } from '@bitten/contracts';
import type { BlobStore } from './blob-store.ts';
import { HttpError } from './errors.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';
import type { AssetRecord, Store } from './store.ts';
import type { VaultService } from './vault.ts';

export const assetNotFound = (): HttpError => new HttpError(404, 'asset not found', 'asset.notFound');

export function toDto(a: AssetRecord): AssetDto {
  const { sha256: _sha256, ...dto } = a;
  return dto;
}

export interface RelocateOptions {
  /** 위치 기본 저장소 대신 읽을 저장소(예: 해제된 비밀 폴더의 평문 시점). */
  sourceStore?: BlobStore;
  targetStore?: BlobStore;
  /** 테스트용 크래시 주입 훅: 대상 쓰기 완료 후, DB location 확정 직전에 호출된다. */
  onBeforeCommit?: (id: string) => void;
}

export function createAssetBlobs(
  store: Store,
  stores: Partial<Record<AssetLocation, BlobStore>>,
  vault: VaultService | undefined,
) {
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

  return { storeFor, read: readFromStore, remove: removeFromStore };
}

export function createRelocator({
  store,
  blobs,
  now,
  spaceProbe,
  notify,
}: {
  store: Store;
  blobs: ReturnType<typeof createAssetBlobs>;
  now: () => number;
  spaceProbe: SpaceProbe | undefined;
  notify: () => void;
}) {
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
        const srcStore = blobs.storeFor(asset.location);
        const dstStore = options.targetStore ?? blobs.storeFor(to);
        if (dstStore && dstStore !== srcStore) {
          const bytes = options.sourceStore ? await options.sourceStore.get(asset.id) : await blobs.read(asset);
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
        const srcStore = blobs.storeFor(asset.location);
        const dstStore = options.targetStore ?? blobs.storeFor(to);
        if (dstStore && dstStore !== srcStore) {
          const bytes = options.sourceStore ? await options.sourceStore.get(asset.id) : await blobs.read(asset);
          if (!bytes) throw assetNotFound();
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
        await blobs.remove(asset.location, asset.id);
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
      const srcStore = blobs.storeFor(record.location);
      const dstStore = blobs.storeFor(pendingLocation);
      const targetHasBlob = dstStore ? await dstStore.exists(record.id) : false;

      if (targetHasBlob || dstStore === srcStore) {
        const trashedAt = pendingLocation === 'trash' ? (record.trashedAt ?? now()) : undefined;
        store.assets.commitLocation(record.id, pendingLocation, trashedAt);
        if (dstStore && dstStore !== srcStore) {
          await blobs.remove(record.location, record.id);
        }
        changed = true;
      } else {
        store.assets.setPendingLocation([record.id], null);
        changed = true;
      }
    }
    if (changed) notify();
  };

  return { relocate, recoverPending };
}
