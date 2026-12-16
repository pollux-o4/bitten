import { ref, watch } from 'vue';

/**
 * JOB-002 멈추기: 누르는 즉시 '멈추는 중'(낙관적), 두 번 눌러도 한 번만 보낸다.
 * 보내기에 실패하면 되돌려 다시 누를 수 있게, 다른 작업으로 바뀌면 새로 시작.
 */
export function useJobStop(job: () => string, cancel: () => ((id: string) => Promise<unknown>) | undefined) {
  const stopping = ref(false);
  watch(job, () => {
    stopping.value = false;
  });
  async function stop() {
    const send = cancel();
    if (!send || stopping.value) return;
    stopping.value = true;
    try {
      await send(job());
    } catch {
      stopping.value = false;
    }
  }
  return { stopping, stop };
}
