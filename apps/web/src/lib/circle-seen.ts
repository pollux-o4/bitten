import { storyStart } from '@bitten/ui';
import { ref } from 'vue';
import { type DeviceStore, deviceStore, readJson, writeJson } from './persisted';
import { author, type Photo } from './photo-source';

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

const isSeenMap = (v: unknown): v is Record<string, number> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 사람마다 마지막으로 본 글 시각. 방장·참여자는 키가 달라 한 기기에서 섞이지 않는다(activity와 같은 규칙). */
export function useCircleSeen(side: string, store: DeviceStore | undefined = deviceStore()) {
  const key = `bitten-circle-seen:${side}`;
  const seen = ref(readJson(store, key, {}, isSeenMap));
  return {
    seenAt: (person: string) => seen.value[person] ?? 0,
    markSeen(person: string, at: number) {
      if ((seen.value[person] ?? 0) >= at) return;
      seen.value = { ...seen.value, [person]: at };
      writeJson(store, key, seen.value);
    },
  };
}

/** SHARE-015 스토리 한 줄: 서클 줄 순서 중 글이 있는 사람, 글은 오래된 순, 시작은 첫 안 본 글. 열 때 한 번 만든다. */
export interface StoryLaneOf {
  key: string;
  ids: string[];
  start: number;
  fresh: boolean;
}
export function storyLanes(
  people: readonly { key: string }[],
  items: readonly Photo[],
  seenAt: (key: string) => number,
): StoryLaneOf[] {
  const by = new Map<string, Photo[]>();
  for (const p of items) {
    if (p.sensitive) continue; // 가린 글은 탭 없이 넘어가는 보기에 띄우지 않는다
    const k = author(p).key;
    const list = by.get(k);
    if (list) list.push(p);
    else by.set(k, [p]);
  }
  return people.flatMap(({ key }) => {
    const mine = by.get(key)?.sort((a, b) => a.createdAt - b.createdAt);
    if (!mine) return [];
    const ats = mine.map((p) => p.createdAt);
    const seen = seenAt(key);
    return [{ key, ids: mine.map((p) => p.id), start: storyStart(ats, seen), fresh: ats.some((at) => at > seen) }];
  });
}
