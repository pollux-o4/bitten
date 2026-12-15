// SHARE-006 피드 모델(SSoT): 목록 → 서클 줄 · 게시물 반응. 화면은 이 결과만 그린다.
// 반응(하트·저장·댓글)은 ReactionStore 뒤에 둔다(Strategy): 지금은 이 기기 메모리, 계약이 생기면 host 구현으로 바꾼다.

import type { ProfileDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { reactive } from 'vue';
import { author, type Photo } from './photo-source';

interface Comment {
  readonly id: string;
  readonly who: string;
  readonly text: string;
  readonly at: number;
}
interface Reaction {
  liked: boolean;
  saved: boolean;
  comments: Comment[];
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

export interface ReactionStore {
  /** 이 그림의 반응(없으면 만든다). 하트·저장은 화면이 v-model로 바로 바꾼다. */
  of(id: string): Reaction;
  /** 빈 글은 무시한다. 붙인 댓글을 돌려준다. */
  comment(id: string, who: string, text: string, now?: number): Comment | undefined;
}

/** 이 기기 메모리 반응. 항목마다 O(1). 피드·프로필(저장 탭)이 같은 것을 본다. */
export function memoryReactions(): ReactionStore {
  const map = reactive(new Map<string, Reaction>());
  const of = (id: string): Reaction => {
    if (!map.has(id)) map.set(id, { liked: false, saved: false, comments: [] });
    return map.get(id) as Reaction;
  };
  let seq = 0;
  return {
    of,
    comment(id, who, text, now = Date.now()) {
      const body = text.trim();
      if (!body) return undefined;
      seq += 1;
      const c = { id: `${id}:${seq}`, who, text: body, at: now };
      of(id).comments.push(c);
      return c;
    },
  };
}

/** 이 탭에서 피드와 프로필이 함께 쓰는 반응(SSoT). */
export const deviceReactions = memoryReactions();
