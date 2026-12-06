// 도메인 핵심. 외부 패키지를 import하지 않는다(depcruise 규칙 domain-no-external).
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface Job {
  readonly id: string;
  readonly workflowId: string;
  readonly status: JobStatus;
  readonly progress: number;
}

/** 엔진에서 받은 단계 수로 진행률(0~1)을 계산한다. */
export function progressOf(step: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, step / total));
}

/** 생성 엔진 포트. ComfyUI 어댑터(@bitten/comfy)와 테스트용 가짜가 구현한다. */
export interface ComfyPort {
  queue(workflowId: string, inputs: Readonly<Record<string, unknown>>): Promise<Job>;
}
