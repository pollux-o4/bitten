// GAL-001 5·6 사진 동작 흐름 하나(Facade): 즐겨찾기 방향·결과 알림·되돌리기·실패 알림을 역할과 무관하게 한 곳에서.
// 포트는 실행만 하고(방장 store · 참여자 정리 API), 문구·되돌리기는 ASSET_ACTIONS 표가 정본이다.
import { t, tKey } from '@bitten/ui';
import { type AssetActionId, assetAction } from './asset-actions';
import type { GalleryAct, GalleryPhoto, GalleryPort } from './gallery-port';
import { ApiError } from './http';
import { notify } from './toast';

/** 즐겨찾기 방향(SSoT): 모두 켜져 있으면 끄고, 하나라도 꺼져 있으면 켠다. */
const favoriteTarget = (photos: readonly Pick<GalleryPhoto, 'favorite'>[]) => !photos.every((p) => p.favorite);

/** 실패는 그 까닭(화면 문구)을 알림 자리에. */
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
    const ok = await guard(() => g.move(id, ids));
    if (!ok) return false;
    const a = assetAction(id);
    const back = a.undo;
    notify({
      message: tKey(a.done, { count: ids.length }),
      ...(back ? { undo: async () => void (await move(back, ids)) } : {}),
    });
    return true;
  }
  async function favorite(photos: readonly GalleryPhoto[]): Promise<boolean> {
    const on = favoriteTarget(photos);
    const ok = await guard(() =>
      g.favorite(
        photos.map((p) => p.id),
        on,
      ),
    );
    if (ok && on) notify({ message: t('asset.done.favorite', { count: photos.length }) });
    return !!ok;
  }
  /** 고르기 막대 동작(올리기 밖). 고르기를 마칠지 돌려준다. */
  async function run(act: Exclude<GalleryAct, 'publish'>, photos: readonly GalleryPhoto[]): Promise<boolean> {
    const ids = photos.map((p) => p.id);
    if (act === 'favorite') {
      await favorite(photos);
      return false;
    }
    if (act === 'share') return g.share ? !!(await guard(() => g.share?.(ids) ?? Promise.resolve(false))) : false;
    return move(act, ids);
  }
  return { move, favorite, run };
}
