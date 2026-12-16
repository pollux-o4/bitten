// SHARE-006: 좋아요는 host가 원본(SHARE-012), 저장은 이 기기 저장소.

import type { ProfileDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { readonly, ref } from 'vue';
import { author, type Photo } from './photo-source';
import type { SharedGalleryApi } from './share-api';

// SHARE-009
export interface Person {
  key: string;
  name: string;
  host: boolean;
  me: boolean;
  bio?: string | undefined;
  avatar?: string | undefined;
  avatarAt?: number | undefined;
  posts: number;
}

const nameOf = (p: Pick<ProfileDto, 'host' | 'mine' | 'name'>) =>
  p.name?.trim() || (p.host ? t('gallery.shelf.host') : p.mine ? t('gallery.shared.me') : '');

export function circlePeople(items: readonly Photo[], profiles: readonly ProfileDto[] = []): Person[] {
  const byKey = new Map(profiles.map((p) => [p.author, p]));
  const out = new Map<string, Person>();
  const add = (key: string, fallback: () => Person) => {
    if (out.has(key)) return;
    const p = byKey.get(key);
    out.set(
      key,
      p
        ? {
            key,
            name: nameOf(p),
            host: p.host,
            me: p.mine,
            bio: p.bio,
            avatar: p.avatar,
            avatarAt: p.avatarAt,
            posts: p.posts,
          }
        : fallback(),
    );
  };
  const me = profiles.find((p) => p.mine);
  if (me) add(me.author, () => ({ key: me.author, name: '', host: false, me: true, posts: 0 }));
  for (const item of items) {
    const a = author(item);
    add(a.key, () => ({ key: a.key, name: a.label, host: a.kind === 'host', me: a.kind === 'me', posts: 0 }));
  }
  for (const p of profiles) add(p.author, () => ({ key: p.author, name: '', host: false, me: false, posts: 0 }));
  return [...out.values()];
}

/** 사람 얼굴 주소 한 곳(SSoT): 피드 줄·프로필 머리가 같이 쓴다. */
export const faceOf = (api: SharedGalleryApi, p: Person | undefined): string | undefined =>
  p &&
  api.faceUrl({
    author: p.key,
    ...(p.avatar ? { avatar: p.avatar } : {}),
    ...(p.avatarAt !== undefined ? { avatarAt: p.avatarAt } : {}),
  });

type SaveShelf = Pick<Storage, 'getItem' | 'setItem'>;
const shelf = (): SaveShelf | undefined => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
};
/** 저장 때 남기는 글 요약: 다시 그리고 열 만큼만. 좋아요·댓글 수는 낡으니 두지 않는다. */
const snapshot = (p: Photo): Photo => ({
  id: p.id,
  createdAt: p.createdAt,
  alt: p.alt,
  ...(p.by !== undefined ? { by: p.by } : {}),
  ...(p.author !== undefined ? { author: p.author } : {}),
  ...(p.mine ? { mine: true } : {}),
  ...(p.sensitive ? { sensitive: true } : {}),
  ...(p.settings ? { settings: p.settings } : {}),
});
const readSaves = (store: SaveShelf | undefined, key: string): Photo[] => {
  try {
    const v: unknown = JSON.parse(store?.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter((p): p is Photo => typeof p?.id === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * SHARE-012 4: 저장은 이 기기에만. 누를 때 글 요약을 함께 둬서 피드를 덜 내려도·앱을 다시 열어도 저장 탭에 남는다.
 * 최근 저장이 앞. 같은 칸(side)은 한 목록을 같이 쓴다.
 */
export function deviceSaves(side: string, store: SaveShelf | undefined = shelf()) {
  const key = `bitten-saves:${side}`;
  const list = ref<Photo[]>(readSaves(store, key));
  const write = () => {
    try {
      store?.setItem(key, JSON.stringify(list.value));
    } catch {
      // 기억 실패는 이번 화면 동작에 영향 없다.
    }
  };
  return {
    list: readonly(list),
    has: (id: string) => list.value.some((p) => p.id === id),
    set(p: Photo, on: boolean) {
      const rest = list.value.filter((x) => x.id !== p.id);
      list.value = on ? [snapshot(p), ...rest] : rest;
      write();
    },
  };
}
export type DeviceSaves = ReturnType<typeof deviceSaves>;
const sideSaves = new Map<string, DeviceSaves>();
export const savesOf = (side: string): DeviceSaves => {
  const got = sideSaves.get(side) ?? deviceSaves(side);
  sideSaves.set(side, got);
  return got;
};

// SHARE-012 1·2: 낙관적 반영 후 실패 시 복구. host가 멱등이라 마지막 응답이 이긴다.
export function hostLikes(api: () => Pick<SharedGalleryApi, 'like'>) {
  return {
    others: (p: Photo) => (p.likes ?? 0) - (p.liked ? 1 : 0),
    async set(p: Photo, on: boolean) {
      if (!!p.liked === on) return;
      const before = { likes: p.likes ?? 0, liked: !!p.liked };
      p.liked = on;
      p.likes = before.likes + (on ? 1 : -1);
      try {
        Object.assign(p, await api().like(p.id, on));
      } catch {
        Object.assign(p, before);
      }
    },
  };
}
