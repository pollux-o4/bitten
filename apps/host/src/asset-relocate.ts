// GAL-002 · GAL-003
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
  sourceStore?: BlobStore;
  targetStore?: BlobStore;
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
  type Move = { asset: AssetRecord; dst: BlobStore | undefined; copies: boolean };
  const planMoves = (targets: readonly AssetRecord[], to: AssetLocation, options: RelocateOptions): Move[] =>
    targets.map((asset) => {
      const dst = options.targetStore ?? blobs.storeFor(to);
      return { asset, dst, copies: !!dst && dst !== blobs.storeFor(asset.location) };
    });
  const readSource = (asset: AssetRecord, options: RelocateOptions) =>
    options.sourceStore ? options.sourceStore.get(asset.id) : blobs.read(asset);

  const checkSpace = async (moves: readonly Move[], options: RelocateOptions): Promise<void> => {
    if (!spaceProbe) return;
    let requiredBytes = 0;
    for (const { asset, copies } of moves) {
      if (copies) requiredBytes += (await readSource(asset, options))?.length ?? 0;
    }
    await ensureSpace(spaceProbe, requiredBytes);
  };

  const copyOne = async ({ asset, dst, copies }: Move, options: RelocateOptions): Promise<void> => {
    if (!copies) return;
    const bytes = await readSource(asset, options);
    if (!bytes) throw assetNotFound();
    await dst?.put(asset.id, bytes);
  };
  const writeAll = async (moves: readonly Move[], options: RelocateOptions): Promise<void> => {
    let done = 0;
    try {
      for (const move of moves) {
        await copyOne(move, options);
        done++;
      }
    } catch (err) {
      for (const { asset, dst, copies } of moves.slice(0, done)) if (copies) await dst?.remove(asset.id);
      throw err;
    }
  };

  const relocate = async (
    ids: readonly string[],
    to: AssetLocation,
    options: RelocateOptions = {},
  ): Promise<AssetDto[]> => {
    const targets = store.assets.listByIds(ids).filter((a) => a.location !== to);
    if (targets.length === 0) return [];
    const moves = planMoves(targets, to, options);
    await checkSpace(moves, options);

    const targetIds = targets.map((a) => a.id);
    store.assets.setPendingLocation(targetIds, to);
    try {
      await writeAll(moves, options);
    } catch (err) {
      store.assets.setPendingLocation(targetIds, null);
      throw err;
    }
    for (const { asset } of moves) options.onBeforeCommit?.(asset.id);

    const trashedAt = to === 'trash' ? now() : undefined;
    store.transaction(() => {
      for (const { asset } of moves) store.assets.commitLocation(asset.id, to, trashedAt);
    });
    for (const { asset, copies } of moves) if (copies) await blobs.remove(asset.location, asset.id);

    notify();
    return store.assets.listByIds(targetIds).map(toDto);
  };

  const recoverOne = async (record: AssetRecord, pendingLocation: AssetLocation): Promise<void> => {
    const src = blobs.storeFor(record.location);
    const dst = blobs.storeFor(pendingLocation);
    if (dst !== src && !(dst && (await dst.exists(record.id)))) {
      store.assets.setPendingLocation([record.id], null);
      return;
    }
    const trashedAt = pendingLocation === 'trash' ? (record.trashedAt ?? now()) : undefined;
    store.assets.commitLocation(record.id, pendingLocation, trashedAt);
    if (dst && dst !== src) await blobs.remove(record.location, record.id);
  };

  const recoverPending = async (): Promise<void> => {
    const pending = store.assets.listPending();
    if (pending.length === 0) return;
    for (const { record, pendingLocation } of pending) await recoverOne(record, pendingLocation);
    notify();
  };

  return { relocate, recoverPending };
}
