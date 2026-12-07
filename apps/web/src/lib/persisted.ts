import { ref } from 'vue';

/** localStorage에 기억하는 문자열 집합(접힌 폴더 등). 읽기 실패·깨진 값이면 기본값. */
export function usePersistedSet(key: string, fallback: readonly string[]) {
  const read = (): string[] => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [...fallback];
    } catch {
      return [...fallback];
    }
  };
  const set = ref(new Set(read()));
  function toggle(item: string) {
    const next = new Set(set.value);
    if (!next.delete(item)) next.add(item);
    set.value = next;
    localStorage.setItem(key, JSON.stringify([...next]));
  }
  return { has: (item: string) => set.value.has(item), toggle };
}
