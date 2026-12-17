// GAL-001
import { type AssetDto, TRASH_RETENTION_DAYS } from '@bitten/contracts';
import type { IconName } from '@bitten/ui';
import { type ComputedRef, type InjectionKey, inject, provide, type Ref } from 'vue';
import type { AssetActionId } from './asset-actions';
import type { ShelfPhase } from './photo-source';

export type GalleryRole = 'owner' | 'member';

export type GalleryPhoto = Pick<AssetDto, 'id' | 'prompt' | 'model' | 'width' | 'height' | 'createdAt' | 'favorite'> &
  Partial<
    Pick<
      AssetDto,
      'usedPrompt' | 'seed' | 'origin' | 'location' | 'trashedAt' | 'media' | 'mime' | 'duration' | 'name' | 'tags'
    >
  >;

export type GalleryView = 'all' | 'fav' | 'shared' | 'trash';
export type GalleryAct = 'favorite' | 'share' | 'publish' | 'vault' | 'trash';

const ROLES = {
  owner: {
    views: ['all', 'fav', 'shared', 'trash'],
    acts: ['favorite', 'share', 'publish', 'vault', 'trash'],
    vault: true,
  },
  // 공유·비밀 폴더는 방장 PC 평문 파일이라 참여자에 없음.
  member: { views: ['all', 'fav', 'shared', 'trash'], acts: ['favorite', 'publish', 'trash'], vault: false },
} as const satisfies Record<
  GalleryRole,
  { views: readonly GalleryView[]; acts: readonly GalleryAct[]; vault: boolean }
>;

export const hasVault = (role: GalleryRole) => ROLES[role].vault;
export const actsOf = (role: GalleryRole): readonly GalleryAct[] => ROLES[role].acts;

export const galleryViews = (role: GalleryRole, sharing: boolean): GalleryView[] =>
  ROLES[role].views.filter((v) => v !== 'shared' || sharing);

export const ACT_LOOK = {
  favorite: { icon: 'heart', label: 'asset.action.favorite', danger: false },
  share: { icon: 'share', label: 'asset.action.share', danger: false },
  publish: { icon: 'plus', label: 'gallery.shared.publish', danger: false },
  vault: { icon: 'lock', label: 'asset.action.vault', danger: false },
  trash: { icon: 'trash', label: 'asset.action.trash', danger: true },
} as const satisfies Record<GalleryAct, { icon: IconName; label: string; danger: boolean }>;

export function galleryActs(role: GalleryRole, count: number, sharing: boolean): GalleryAct[] {
  return ROLES[role].acts.filter((a) => (a === 'publish' ? count === 1 && sharing : count > 0));
}

const VIEWER_ACTS = ['favorite', 'publish', 'trash'] as const satisfies readonly GalleryAct[];
export function viewerActs(role: GalleryRole, at: { inGallery: boolean; sharing: boolean }) {
  return VIEWER_ACTS.filter(
    (a) =>
      (ROLES[role].acts as readonly GalleryAct[]).includes(a) &&
      (a === 'favorite' || at.inGallery) &&
      (a !== 'publish' || at.sharing),
  );
}

interface Publishable {
  bytes: Uint8Array;
  settings?: Record<string, unknown> | undefined;
  /** 소리 등 그림이 아닌 원본(GAL-001 7). 없으면 PNG 그림. */
  file?: { type: string; name: string } | undefined;
}

export interface GalleryPort {
  role: GalleryRole;
  photos: ComputedRef<readonly GalleryPhoto[]>;
  phase: ComputedRef<ShelfPhase>;
  sharing: ComputedRef<boolean>;
  note: ComputedRef<string>;
  thumb: (id: string) => string;
  src: (id: string) => string;
  /** 뷰어에 띄울 가벼운 판(없으면 src). 내려받기는 늘 src */
  view?: (id: string) => string;
  reload: () => Promise<unknown>;
  favorite: (ids: readonly string[], on: boolean) => Promise<boolean>;
  move: (id: AssetActionId, ids: readonly string[]) => Promise<boolean>;
  share?: (ids: readonly string[]) => Promise<boolean>;
  publishable: (id: string) => Promise<Publishable>;
  publishing: Ref<string | undefined>;
  bin: TrashBin;
}

const DAY_MS = 86_400_000;
export const trashDaysLeft = (trashedAt: number | undefined, now: number) =>
  trashedAt === undefined
    ? TRASH_RETENTION_DAYS
    : Math.max(0, Math.ceil((trashedAt + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS));

// GAL-002
interface TrashBin {
  items: ComputedRef<readonly GalleryPhoto[]>;
  load: () => Promise<unknown>;
  empty: () => Promise<unknown>;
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
