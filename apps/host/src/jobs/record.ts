// 작업 기록(JobRecord)의 공통 규칙.
import type { JobDto } from '@bitten/contracts';
import { readableEngineError } from '@bitten/domain';
import type { JobRecord } from '../store.ts';

/** 밖으로 내보낼 모양. 예전 기록의 엔진 원문 까닭도 한 줄로 읽히게 바꾼다(JOB-001). */
export const toJobDto = ({
  promptId: _p,
  seed: _s,
  since: _t,
  sealTo: _k,
  startedAt: _st,
  finishedAt: _fn,
  ...dto
}: JobRecord): JobDto => (dto.error ? { ...dto, error: readableEngineError(dto.error) } : dto);

/** 실행 중에만 의미 있는 필드(JOB-002)를 뺀다. */
export function idle({ step: _a, steps: _b, eta: _c, preview: _d, since: _e, ...rest }: JobRecord): JobRecord {
  return rest;
}
