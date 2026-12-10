import { ref } from 'vue';
import { useBusy } from './busy';
import type { Outcome } from './store';

/** 동작 버튼 묶음(저장·복제·삭제…): 한 번에 하나만 돌고, 실패 문구는 그 자리(error)에 남는다. 다음 동작을 시작하면 지운다. */
export function useAction<K extends string>() {
  const busy = useBusy<K>();
  const error = ref('');
  let running = false;
  return {
    is: busy.is,
    error,
    /** 성공한 결과. 실패했거나 다른 동작이 도는 중이면 undefined. */
    async run<T>(key: K, task: () => Promise<Outcome<T>>): Promise<{ value: T } | undefined> {
      if (running) return undefined;
      running = true;
      error.value = '';
      try {
        const out = await busy.during(key, task);
        if (out.ok) return { value: out.value };
        error.value = out.error;
        return undefined;
      } finally {
        running = false;
      }
    },
  };
}
