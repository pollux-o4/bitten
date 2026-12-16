// SHARE-006: 좋아요는 host가 원본(SHARE-012), 저장은 기기 메모리.

import type { ProfileDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { reactive } from 'vue';
import { author, type Photo } from './photo-source';
import type { SharedGalleryApi } from './share-api';

interface Reaction {
  saved: boolean;
}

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

interface SaveStore {
  of(id: string): Reaction;
}

// SHARE-012 4
function memorySaves(): SaveStore {
  const map = reactive(new Map<string, Reaction>());
  return {
    of(id) {
      if (!map.has(id)) map.set(id, { saved: false });
      return map.get(id) as Reaction;
    },
  };
}
export const deviceSaves = memorySaves();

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
