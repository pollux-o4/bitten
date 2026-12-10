import { computed, shallowRef } from 'vue';

interface Snapshot<T> {
  item: T;
  index: number;
  total: number;
}

/**
 * 목록 위의 현재 항목 하나(Iterator + Memento). 비동기 작업이 목록에서 항목을 먼저 빼도(낙관적 반영)
 * 작업이 끝날 때까지 그 항목과 순번을 붙잡아 화면이 사라지거나 튀지 않게 한다.
 * 위치 찾기는 id가 바뀔 때만 O(n), 나머지는 O(1).
 */
export function useListCursor<T extends { id: string }>(items: () => readonly T[], id: () => string) {
  const held = shallowRef<Snapshot<T> | null>(null);
  const live = computed(() => items().findIndex((a) => a.id === id()));
  const busy = computed(() => held.value !== null);

  /** 붙잡는 동안은 넘기지 않는다. */
  const neighbor = (d: number): T | undefined => (held.value ? undefined : items()[live.value + d]);

  /** 작업 하나만 받는다(진행 중이면 무시). after: 현재가 빠진 뒤 보여 줄 항목(다음, 없으면 이전). */
  async function hold<R>(task: (item: T, after: T | undefined) => Promise<R>): Promise<R | undefined> {
    const list = items();
    const item = list[live.value];
    if (held.value || !item) return undefined;
    held.value = { item, index: live.value, total: list.length };
    try {
      return await task(item, list[live.value + 1] ?? list[live.value - 1]);
    } finally {
      held.value = null;
    }
  }

  return {
    current: computed(() => held.value?.item ?? items()[live.value]),
    index: computed(() => held.value?.index ?? live.value),
    total: computed(() => held.value?.total ?? items().length),
    busy,
    neighbor,
    hold,
  };
}
