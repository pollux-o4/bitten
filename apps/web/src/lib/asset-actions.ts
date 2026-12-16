import type { CopyKey, IconName } from '@bitten/ui';

/** Apple HIG: 되돌릴 수 있으면 undo, 없으면 confirm을 쓴다. */
export const PURGE_CONFIRM = {
  title: 'asset.confirm.purgeTitle',
  body: 'asset.confirm.purgeBody',
  action: 'asset.action.purge',
} as const satisfies Confirm;

type Confirm = { title: CopyKey; body: CopyKey; action: CopyKey };

export type AssetActionId = 'trash' | 'restore' | 'vault' | 'unvault' | 'purge';
export type AssetList = 'assets' | 'trash' | 'vault';

export interface AssetAction {
  label: CopyKey;
  icon: IconName;
  tone: 'default' | 'danger';
  from: AssetList;
  done: CopyKey;
  undo?: AssetActionId;
  confirm?: Confirm;
  needsVault?: true;
}

export const ASSET_ACTIONS = {
  trash: {
    label: 'asset.action.trash',
    icon: 'trash',
    tone: 'danger',
    from: 'assets',
    done: 'asset.done.trash',
    undo: 'restore',
  },
  restore: {
    label: 'asset.action.restore',
    icon: 'redo',
    tone: 'default',
    from: 'trash',
    done: 'asset.done.restore',
    undo: 'trash',
  },
  vault: {
    label: 'asset.action.vault',
    icon: 'lock',
    tone: 'default',
    from: 'assets',
    done: 'asset.done.vault',
    undo: 'unvault',
    needsVault: true,
  },
  unvault: {
    label: 'asset.action.unvault',
    icon: 'photos',
    tone: 'default',
    from: 'vault',
    done: 'asset.done.unvault',
    undo: 'vault',
    needsVault: true,
  },
  purge: {
    label: 'asset.action.purge',
    icon: 'trash',
    tone: 'danger',
    from: 'trash',
    done: 'asset.done.purge',
    confirm: PURGE_CONFIRM,
  },
} as const satisfies Record<AssetActionId, AssetAction>;

export const assetAction = (id: AssetActionId): AssetAction => ASSET_ACTIONS[id];

export const ACTIONS_AT: Record<AssetList, readonly AssetActionId[]> = {
  assets: ['vault', 'trash'],
  trash: ['restore', 'purge'],
  vault: ['unvault'],
};
