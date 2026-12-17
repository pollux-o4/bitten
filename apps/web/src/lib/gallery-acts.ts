// GAL-001 5·6
import { t, tKey } from '@bitten/ui';
import { type AssetActionId, assetAction } from './asset-actions';
import type { GalleryAct, GalleryPhoto, GalleryPort } from './gallery-port';
import { ApiError } from './http';
import { notify, retire } from './toast';

const favoriteTarget = (photos: readonly Pick<GalleryPhoto, 'favorite'>[]) => !photos.every((p) => p.favorite);

async function guard<T>(task: () => Promise<T>): Promise<T | false> {
  try {
    return await task();
  } catch (e) {
    notify({ message: e instanceof ApiError ? e.message : t('asset.fail.act') }); // 끊김 등은 원문 대신 화면 문구
    return false;
  }
}

export function photoActions(g: GalleryPort) {
  async function move(id: AssetActionId, ids: readonly string[]): Promise<boolean> {
    if (!ids.length) return false;
    retire();
    if (!(await guard(() => g.move(id, ids)))) return false;
    const { done, undo } = assetAction(id);
    notify({
      message: tKey(done, { count: ids.length }),
      ...(undo ? { undo: async () => void (await move(undo, ids)) } : {}),
    });
    return true;
  }
  async function favorite(photos: readonly GalleryPhoto[]): Promise<boolean> {
    const on = favoriteTarget(photos);
    const ids = photos.map((p) => p.id);
    const ok = await guard(() => g.favorite(ids, on));
    if (ok && on) notify({ message: t('asset.done.favorite', { count: photos.length }) });
    return !!ok;
  }
  async function run(act: Exclude<GalleryAct, 'publish'>, photos: readonly GalleryPhoto[]): Promise<boolean> {
    if (act === 'favorite') {
      await favorite(photos); // 즐겨찾기는 고르기를 유지한다.
      return false;
    }
    const ids = photos.map((p) => p.id);
    const share = g.share;
    if (act === 'share') return !!share && !!(await guard(() => share(ids)));
    return move(act, ids);
  }
  return { move, favorite, run };
}
