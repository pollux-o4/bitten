import type { JobStatus } from './types.ts';

const TRANSITIONS: Record<JobStatus, ReadonlySet<JobStatus>> = {
  queued: new Set(['running', 'canceled']),
  running: new Set(['done', 'failed', 'canceled']),
  done: new Set(),
  failed: new Set(),
  canceled: new Set(),
};

/** 작업 상태 전이 가능 여부를 반환한다(JOB-001). */
export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from].has(to);
}

/** 엔진 RunState 상태를 반영한 다음 상태. 끝 상태는 유지(JOB-001). */
export function nextStatus(current: JobStatus, engine: JobStatus): JobStatus {
  return canTransition(current, engine) ? engine : current;
}
