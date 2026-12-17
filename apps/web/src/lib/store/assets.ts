import type { AssetDto } from '@bitten/contracts';
import { api } from '../api';
import { ASSET_ACTIONS, type AssetActionId } from '../asset-actions';
import { without } from '../ids';
import { libraryOrder, reloadAssets } from './connection';
import { run } from './outcome';
import { land, state } from './state';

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
  setFavorite: (ids: readonly string[], value: boolean) => {
    const picked = new Set(ids);
    return mark(
      [...state.assets, ...state.vault].filter((a) => picked.has(a.id)),
      value,
    );
  },
  act: (id: AssetActionId, ids: string[]) =>
    run(async () => {
      const { from } = ASSET_ACTIONS[id];
      if (from === 'assets') {
        libraryOrder.bump();
        state.assets = without(state.assets, ids);
      }
      if (from === 'trash') state.trash = without(state.trash, ids);
      if (from === 'vault') state.vault = without(state.vault, ids);
      try {
        await ACT_API[id](ids);
      } finally {
        await reloadAssets();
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
