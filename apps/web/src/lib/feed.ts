// SHARE-006 피드 모델(SSoT): 목록 → 서클 줄 · 게시물 반응. 화면은 이 결과만 그린다.
// 반응(하트·저장·댓글)은 ReactionStore 뒤에 둔다(Strategy): 지금은 이 기기 메모리, 계약이 생기면 host 구현으로 바꾼다.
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

/** 서클 줄: 올린 사람마다 한 번, 목록(최신 순)에서 처음 나온 순서. O(n). */
export function circlePeople(items: readonly Photo[]): { key: string; name: string }[] {
  const seen = new Map<string, { key: string; name: string }>();
  for (const p of items) {
    const a = author(p);
    if (!seen.has(a.key)) seen.set(a.key, { key: a.key, name: a.label });
  }
  return [...seen.values()];
}

export interface ReactionStore {
  /** 이 그림의 반응(없으면 만든다). 하트·저장은 화면이 v-model로 바로 바꾼다. */
  of(id: string): Reaction;
  /** 빈 글은 무시한다. 붙인 댓글을 돌려준다. */
  comment(id: string, who: string, text: string, now?: number): Comment | undefined;
}

/** 이 기기 메모리 반응. 항목마다 O(1). */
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
