// web ↔ host 경계 계약. 런타임 검증 스키마가 타입의 원본이다.
import * as v from 'valibot';

export const JobDto = v.object({
  id: v.string(),
  workflowId: v.string(),
  status: v.picklist(['queued', 'running', 'done', 'failed']),
  progress: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
});
export type JobDto = v.InferOutput<typeof JobDto>;

export const HealthDto = v.object({ ok: v.boolean(), engine: v.picklist(['up', 'starting', 'down']) });
export type HealthDto = v.InferOutput<typeof HealthDto>;
