// SHARE-006 피드 모델(SSoT): 목록 → 서클 줄 · 게시물 반응. 화면은 이 결과만 그린다.
// 좋아요는 host가 원본(SHARE-012, hostLikes), 저장은 이 기기에만(SaveStore). 댓글은 lib/social.

import type { ProfileDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { reactive } from 'vue';
import { author, type Photo } from './photo-source';
import type { SharedGalleryApi } from './share-api';

interface Reaction {
  saved: boolean;
}

/** 서클의 한 사람(SHARE-009): 프로필 + 목록에서 처음 나온 순서. 화면은 이 값만 그린다. */
export interface Person {
  key: string;
  name: string;
  host: boolean;
  me: boolean;
  bio?: string | undefined;
  /** 아바타 공용 항목 id(주소는 부르는 쪽 fileUrl). */
  avatar?: string | undefined;
  posts: number;
}

const nameOf = (p: Pick<ProfileDto, 'host' | 'mine' | 'name'>) =>
  p.mine ? t('gallery.shared.me') : p.host ? t('gallery.shelf.host') : (p.name ?? '');

/**
 * 서클 줄: 나 맨 앞, 다음은 최근에 올린 순(목록에서 처음 나온 순), 안 올린 사람은 끝. O(n + m).
 * 프로필이 아직 없으면(옛 host·불러오기 실패) 목록의 올린 사람만으로 만든다.
 */
export function circlePeople(items: readonly Photo[], profiles: readonly ProfileDto[] = []): Person[] {
  const byKey = new Map(profiles.map((p) => [p.author, p]));
  const out = new Map<string, Person>();
  const add = (key: string, fallback: () => Person) => {
    if (out.has(key)) return;
    const p = byKey.get(key);
    out.set(
      key,
      p ? { key, name: nameOf(p), host: p.host, me: p.mine, bio: p.bio, avatar: p.avatar, posts: p.posts } : fallback(),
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

interface SaveStore {
  /** 이 그림의 저장 표시(없으면 만든다). 화면이 v-model로 바로 바꾼다. */
  of(id: string): Reaction;
}

/** SHARE-012 4: 저장은 이 기기 메모리. 항목마다 O(1). 피드·프로필(저장 탭)이 같은 것을 본다. */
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

/**
 * SHARE-012 1·2: 좋아요는 host 원본. 누르면 곧바로 바꿔 보이고(낙관적) host 답으로 맞춘다, 실패하면 되돌린다.
 * 같은 그림을 빨리 두 번 눌러도 마지막 답이 이긴다(host는 멱등).
 */
export function hostLikes(api: () => Pick<SharedGalleryApi, 'like'>) {
  return {
    /** 나 말고 누른 사람 수(BFeedPost likes). */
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
