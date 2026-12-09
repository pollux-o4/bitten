import { ref } from 'vue';

/**
 * 화면 비동기 동작의 상태 하나(SSoT): 진행 중엔 다시 누르지 않고, 실패해도 진행 표시가 남지 않으며,
 * 실패 문구는 error 하나에 모인다. 화면마다 busy·try/finally를 따로 짜지 않는다.
 */
export function useTask() {
  const busy = ref(false);
  const error = ref('');
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    if (busy.value) return undefined;
    busy.value = true;
    error.value = '';
    try {
      return await fn();
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
      return undefined;
    } finally {
      busy.value = false;
    }
  }
  return { busy, error, run };
}
