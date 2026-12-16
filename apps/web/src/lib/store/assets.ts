// 결과 사진: 즐겨찾기·휴지통·비밀 폴더.
import type { AssetDto } from '@bitten/contracts';
import { api } from '../api';
import { ASSET_ACTIONS, type AssetActionId } from '../asset-actions';
import { without } from '../ids';
import { refresh } from './connection';
import { run } from './outcome';
import { land, state } from './state';

// 동작 id → API 호출(Strategy). 새 동작은 표와 여기 한 줄만 더한다.
const ACT_API: Record<AssetActionId, (ids: string[]) => Promise<unknown>> = {
  trash: api.trash,
  restore: api.restore,
  vault: api.vault,
  unvault: api.unvault,
  purge: api.purge,
};

const loadTrash = () =>
  land(api.assets('trash'), (trash) => {
    state.trash = trash;
  });
const loadVault = () =>
  land(
    api.assets('vault').catch(() => []),
    (vault) => {
      state.vault = vault;
    },
  );

/** 즐겨찾기를 한 값으로 맞춘다: 낙관적 반영 후 하나라도 실패하면 바꾼 것을 되돌린다. */
const mark = (targets: readonly AssetDto[], value: boolean) =>
  run(async () => {
    const hit = targets.filter((a) => a.favorite !== value);
    for (const a of hit) a.favorite = value;
    const results = await Promise.allSettled(hit.map((a) => api.patch(a.id, { favorite: value })));
    const failed = results.find((r) => r.status === 'rejected');
    results.forEach((r, i) => {
      const a = hit[i];
      if (a && r.status === 'rejected') a.favorite = !value;
    });
    if (failed) throw failed.reason;
    return true;
  });

export const assets = {
  loadVault,
  favorite: (a: AssetDto) => mark([a], !a.favorite),
  /** 여러 장을 한 값으로(고르기 일괄 처리·뷰어). 비밀 폴더 사진도 같은 길. */
  setFavorite: (ids: readonly string[], value: boolean) => {
    const picked = new Set(ids);
    return mark(
      [...state.assets, ...state.vault].filter((a) => picked.has(a.id)),
      value,
    );
  },
  /**
   * 사진 동작 하나의 실행기(ASSET_ACTIONS 표 → API). 낙관적으로 원래 목록에서 먼저 빼고,
   * 실패하면 다시 불러와 화면을 서버와 맞춘다. 성공 여부를 돌려준다(토스트·되돌리기는 화면 셸 몫).
   */
  act: (id: AssetActionId, ids: string[]) =>
    run(async () => {
      const { from } = ASSET_ACTIONS[id];
      if (from === 'assets') state.assets = without(state.assets, ids);
      if (from === 'trash') state.trash = without(state.trash, ids);
      if (from === 'vault') state.vault = without(state.vault, ids);
      try {
        await ACT_API[id](ids);
      } finally {
        await refresh();
        if (from === 'trash' || id === 'trash') await loadTrash();
        if (from === 'vault' || id === 'vault') await loadVault();
      }
      return true as const;
    }),
  loadTrash: () => run(loadTrash),
  emptyTrash: () =>
    run(async () => {
      await api.emptyTrash();
      state.trash = [];
    }),
};
