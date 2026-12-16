import { computed, shallowRef } from 'vue';

interface Snapshot<T> {
  item: T;
  index: number;
  total: number;
}

// 낙관적 삭제 중에도 비동기 작업이 끝날 때까지 현재 항목과 순번을 유지한다.
export function useListCursor<T extends { id: string }>(items: () => readonly T[], id: () => string) {
  const held = shallowRef<Snapshot<T> | null>(null);
  const live = computed(() => items().findIndex((a) => a.id === id()));
  const busy = computed(() => held.value !== null);

  const neighbor = (d: number): T | undefined => (held.value ? undefined : items()[live.value + d]);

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
