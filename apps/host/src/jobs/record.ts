// 작업 기록(JobRecord)의 공통 규칙.
import type { JobDto } from '@bitten/contracts';
import type { JobRecord } from '../store.ts';

export const TERMINAL = new Set(['done', 'failed', 'canceled']);

export const toJobDto = ({ promptId: _p, seed: _s, since: _t, ...dto }: JobRecord): JobDto => dto;

/** 실행 중에만 의미 있는 필드(JOB-002)를 뺀다. */
export function idle({ step: _a, steps: _b, eta: _c, preview: _d, since: _e, ...rest }: JobRecord): JobRecord {
  return rest;
}
