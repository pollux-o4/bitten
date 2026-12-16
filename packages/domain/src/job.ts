import type { JobStatus, RunState } from './types.ts';

const TRANSITIONS: Record<JobStatus, ReadonlySet<JobStatus>> = {
  // 엔진이 정본: 관측 사이에 running을 건너뛰고 끝난 작업도 그 결과를 따른다.
  queued: new Set(['running', 'done', 'failed', 'canceled']),
  running: new Set(['done', 'failed', 'canceled']),
  done: new Set(),
  failed: new Set(),
  canceled: new Set(),
};

// JOB-001
export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from].has(to);
}

// JOB-001
export function nextStatus(current: JobStatus, engine: JobStatus): JobStatus {
  return canTransition(current, engine) ? engine : current;
}

/** 엔진이 작업을 마지막으로 보여 준 뒤 이만큼 보이지 않으면 버린다. 연결 오류·관측 틈 한 번으로 실패 처리하지 않기 위한 유예(JOB-001). */
export const SILENCE_LIMIT_MS = 60_000;
export const LOST_ERROR = '엔진에서 작업이 사라졌다';

/** 한 번의 관측: 엔진이 보여 준 상태, 엔진이 모름(undefined), 엔진에 닿지 못함(Error). */
export type Observation = RunState | undefined | Error;

/** seen = 상태 반영, wait = 유예 중이라 그대로, abandon = 실패 처리하고 엔진에서도 치운다. */
export type Verdict = { kind: 'seen'; state: RunState } | { kind: 'wait' } | { kind: 'abandon'; error: string };

// JOB-001
export function judge(obs: Observation, lastSeen: number, now: number): Verdict {
  if (obs !== undefined && !(obs instanceof Error)) return { kind: 'seen', state: obs };
  if (now - lastSeen < SILENCE_LIMIT_MS) return { kind: 'wait' };
  return { kind: 'abandon', error: obs instanceof Error ? obs.message : LOST_ERROR };
}
