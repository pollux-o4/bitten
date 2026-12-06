// ComfyPort 구현. 실제 ComfyUI HTTP 어댑터는 goal-comfy-shell에서 추가한다.
import type { ComfyPort, Job } from '@bitten/domain';

/** GPU 없이 쓰는 가짜 엔진. 테스트와 목업 전용(AGENTS.md 테스트 격리). */
export function createFakeComfy(): ComfyPort {
  let n = 0;
  return {
    queue: async (workflowId): Promise<Job> => ({ id: `job-${++n}`, workflowId, status: 'queued', progress: 0 }),
  };
}
