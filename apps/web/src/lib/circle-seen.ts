import { ref } from 'vue';
import { author, type Photo } from './photo-source';

/** 마지막으로 본 시각을 두는 곳(기기 로컬). 테스트는 메모리를 넘긴다. */
type SeenStore = Pick<Storage, 'getItem' | 'setItem'>;
export type CircleRing = 'new' | 'seen' | 'none';

/** SHARE-009 서클 링: 안 본 새 글 → new, 다 봄 → seen, 올린 글 없음·나 → none. */
export function circleRing(p: { me: boolean; latestAt: number | undefined; seenAt: number }): CircleRing {
  if (p.me || p.latestAt === undefined) return 'none';
  return p.latestAt > p.seenAt ? 'new' : 'seen';
}

export function latestByAuthor(items: readonly Photo[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of items) {
    const key = author(item).key;
    out.set(key, Math.max(out.get(key) ?? Number.NEGATIVE_INFINITY, item.createdAt));
  }
  return out;
}

const read = (store: SeenStore | undefined, key: string): Record<string, number> => {
  try {
    const v: unknown = JSON.parse(store?.getItem(key) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
};
const local = (): SeenStore | undefined => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
};

/** 사람마다 마지막으로 본 글 시각. 방장·참여자는 키가 달라 한 기기에서 섞이지 않는다(activity와 같은 규칙). */
export function useCircleSeen(side: string, store: SeenStore | undefined = local()) {
  const key = `bitten-circle-seen:${side}`;
  const seen = ref(read(store, key));
  return {
    seenAt: (person: string) => seen.value[person] ?? 0,
    markSeen(person: string, at: number) {
      if ((seen.value[person] ?? 0) >= at) return;
      seen.value = { ...seen.value, [person]: at };
      try {
        store?.setItem(key, JSON.stringify(seen.value));
      } catch {
        // 기억 실패는 이번 화면 동작에 영향 없다.
      }
    },
  };
}
