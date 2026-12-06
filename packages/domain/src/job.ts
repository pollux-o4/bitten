import type { JobStatus } from './index';
/** JOB-001 구현 예정(위임 과업 A). */
export function canTransition(_from: JobStatus, _to: JobStatus): boolean {
  throw new Error('TODO JOB-001');
}
/** 엔진 RunState 상태를 반영한 다음 상태. 끝 상태는 유지(JOB-001). */
export function nextStatus(_current: JobStatus, _engine: JobStatus): JobStatus {
  throw new Error('TODO JOB-001');
}
