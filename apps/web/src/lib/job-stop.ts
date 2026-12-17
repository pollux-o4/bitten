import { computed, reactive, ref, watch } from 'vue';

type Send = (id: string) => Promise<unknown>;

/** 지금 멈춤을 보내는 중인 작업 id(SSoT): 진행 타일·대기열 줄처럼 같은 작업을 가리키는 버튼이 모두 같은 상태를 보이고, 두 번 보내지 않는다. */
const inflight = reactive(new Set<string>());

export const isStopping = (id: string) => inflight.has(id);

/** 보내는 동안만 inflight에 둔다. 성공이면 응답 전에 목록이 이미 맞춰져(store refresh) 작업이 빠진다. */
export async function stopJob(id: string, send: Send | undefined): Promise<boolean> {
  if (!send || inflight.has(id)) return false;
  inflight.add(id);
  try {
    await send(id);
    return true;
  } catch {
    return false;
  } finally {
    inflight.delete(id);
  }
}

/**
 * JOB-002 멈추기: 누르는 즉시 '멈추는 중'(낙관적), 두 번 눌러도 한 번만 보낸다.
 * 성공하면 타일이 빠질 때까지 '멈추는 중'을 지키고, 실패하면 되돌려 다시 누를 수 있게, 다른 작업으로 바뀌면 새로 시작.
 */
export function useJobStop(job: () => string, cancel: () => Send | undefined) {
  const done = ref(false);
  watch(job, () => {
    done.value = false;
  });
  const stopping = computed(() => done.value || isStopping(job()));
  async function stop() {
    if (stopping.value) return;
    const id = job();
    const pending = stopJob(id, cancel());
    if (!isStopping(id)) return; // 보낼 곳 없음
    done.value = await pending;
  }
  return { stopping, stop };
}
