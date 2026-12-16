// GAL-001 5 역할 포트: 갤러리 화면은 하나(SSoT), 사진과 동작만 역할별로 꽂는다(Port/Adapter, gen-port와 같은 꼴).
import type { AssetDto } from '@bitten/contracts';
import type { IconName } from '@bitten/ui';
import { type ComputedRef, type InjectionKey, inject, provide } from 'vue';
import type { ShelfPhase } from './photo-source';

export type GalleryRole = 'owner' | 'member';

/** 격자·뷰어가 그리는 한 장. 방장 에셋과 참여자 봉인본을 같은 모양으로(AssetDto가 그대로 맞는다). */
export type GalleryPhoto = Pick<AssetDto, 'id' | 'prompt' | 'model' | 'width' | 'height' | 'createdAt' | 'favorite'> &
  Partial<Pick<AssetDto, 'seed' | 'origin' | 'location'>>;

export type GalleryView = 'all' | 'fav' | 'shared' | 'trash';
export type GalleryAct = 'favorite' | 'share' | 'publish' | 'vault' | 'trash';

/** 역할 표(SSoT): 차례는 하나, 역할에 없는 것만 빠진다. */
const ROLES = {
  owner: {
    views: ['all', 'fav', 'shared', 'trash'],
    acts: ['favorite', 'share', 'publish', 'vault', 'trash'],
    vault: true,
  },
  // 공유·비밀 폴더는 방장 PC 일(평문 파일)이라 참여자 표에 없다.
  member: { views: ['all', 'fav', 'shared', 'trash'], acts: ['favorite', 'publish', 'trash'], vault: false },
} as const satisfies Record<
  GalleryRole,
  { views: readonly GalleryView[]; acts: readonly GalleryAct[]; vault: boolean }
>;

export const hasVault = (role: GalleryRole) => ROLES[role].vault;
/** 고르기 막대에 그릴 동작(역할 표 차례). */
export const actsOf = (role: GalleryRole): readonly GalleryAct[] => ROLES[role].acts;

/** 보기 차례. 피드는 함께 쓰기가 켜졌을 때만. */
export const galleryViews = (role: GalleryRole, sharing: boolean): GalleryView[] =>
  ROLES[role].views.filter((v) => v !== 'shared' || sharing);

/** 고른 사진 동작 표시(아이콘·문구). 위험 동작은 끝(iOS 사진 앱 배치). */
export const ACT_LOOK = {
  favorite: { icon: 'heart', label: 'asset.action.favorite', danger: false },
  share: { icon: 'share', label: 'asset.action.share', danger: false },
  publish: { icon: 'plus', label: 'gallery.shared.publish', danger: false },
  vault: { icon: 'lock', label: 'asset.action.vault', danger: false },
  trash: { icon: 'trash', label: 'asset.action.trash', danger: true },
} as const satisfies Record<GalleryAct, { icon: IconName; label: string; danger: boolean }>;

/** 지금 쓸 수 있는 동작: 올리기는 한 장·함께 쓰기 켜짐, 나머지는 한 장 이상. */
export function galleryActs(role: GalleryRole, count: number, sharing: boolean): GalleryAct[] {
  return ROLES[role].acts.filter((a) => (a === 'publish' ? count === 1 && sharing : count > 0));
}

/** 올리기 재료(SHARE-006 2): 그림 바이트와 함께 보낼 수 있는 값. */
interface Publishable {
  bytes: Uint8Array;
  settings?: Record<string, unknown> | undefined;
}

export interface GalleryPort {
  role: GalleryRole;
  photos: ComputedRef<readonly GalleryPhoto[]>;
  phase: ComputedRef<ShelfPhase>;
  sharing: ComputedRef<boolean>;
  /** 역할 안내 한 줄(참여자: 누구 PC를 거쳐 만들었는지, SHARE-008 화면). */
  note: ComputedRef<string>;
  thumb: (id: string) => string;
  src: (id: string) => string;
  reload: () => Promise<unknown>;
  /** 고른 것에 동작(올리기 밖). 끝나면 고르기를 마칠지 돌려준다. */
  act: (act: Exclude<GalleryAct, 'publish'>, ids: readonly string[]) => Promise<boolean>;
  publishable: (id: string) => Promise<Publishable>;
  bin: TrashBin;
}

/** GAL-002 휴지통(GAL-001 6 참여자도): 휴지통 화면은 하나, 목록과 동작만 역할별로. */
interface TrashBin {
  items: ComputedRef<readonly GalleryPhoto[]>;
  load: () => Promise<unknown>;
  /** 끝나면 고르기를 비울지. */
  restore: (ids: readonly string[]) => Promise<boolean>;
  purge: (ids: readonly string[]) => Promise<boolean>;
  empty: () => Promise<unknown>;
  /** 영구 삭제로 원본을 잃는 편집본 수(알림용, 없으면 0). */
  dependents: (ids: readonly string[]) => Promise<number>;
}

const KEY: InjectionKey<GalleryPort> = Symbol('gallery-port');
export const provideGallery = (port: GalleryPort) => provide(KEY, port);
export function useGallery(): GalleryPort {
  const port = inject(KEY);
  if (!port)
    throw new Error('GalleryPort not provided: App(owner-gallery) or MemberApp(member-gallery) must provideGallery');
  return port;
}
