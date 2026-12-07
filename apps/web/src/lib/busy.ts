import { reactive } from 'vue';

/** 화면 작업(올리기·저장·복제…)의 진행 표시. 키마다 따로 돌며, 실패해도 표시가 남지 않는다. */
export function useBusy<K extends string>() {
  const running = reactive(new Set<string>()) as Set<K>;
  return {
    is: (key: K) => running.has(key),
    async during<T>(key: K, task: () => Promise<T>): Promise<T> {
      running.add(key);
      try {
        return await task();
      } finally {
        running.delete(key);
      }
    },
  };
}
