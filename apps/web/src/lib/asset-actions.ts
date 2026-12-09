import type { CopyKey, IconName } from '@bitten/ui';

/**
 * 사진 동작 정본(SSoT·Strategy). 화면은 이 표만 보고 버튼·문구·아이콘·되돌리기·확인을 그린다.
 *
 * 규칙(Apple HIG "되돌리기를 확인보다 먼저"): 되돌릴 수 있으면 바로 하고 되돌리기를 준다(undo),
 * 되돌릴 수 없을 때만 묻는다(confirm). 둘 다 없거나 둘 다 있는 동작은 asset-actions.test가 막는다.
 *
 * 동사 = 목적지: "휴지통으로"·"비밀 폴더로". 아이콘도 목적지(휴지통·자물쇠)라 눈가림(보이지 않게)과 헷갈리지 않는다.
 */
/** 영구 삭제 확인 문구(표와 확인 시트가 같은 값을 본다). */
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
  /** 사진이 빠지는 목록(낙관적으로 먼저 뺀다). */
  from: AssetList;
  /** 끝난 뒤 토스트 문구({count}). */
  done: CopyKey;
  /** 되돌리는 동작(역함수). */
  undo?: AssetActionId;
  /** 되돌릴 수 없을 때 묻는 문구. */
  confirm?: Confirm;
  /** 잠긴 비밀 폴더를 먼저 열어야 한다. */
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

/** 사진이 있는 곳 → 그 자리에서 할 수 있는 동작(순서 = 화면 순서, 위험 동작은 끝). */
export const ACTIONS_AT: Record<AssetList, readonly AssetActionId[]> = {
  assets: ['vault', 'trash'],
  trash: ['restore', 'purge'],
  vault: ['unvault'],
};
