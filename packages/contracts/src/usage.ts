import * as v from 'valibot';

// HOST-007: 누가 얼마나 썼나. 작업 기록 한 번 훑기(O(작업 수))로 만든다.
export const UsageUserDto = v.object({
  id: v.string(),
  name: v.string(),
  /** room: 연결된 방이 내 GPU로 돌린 작업(SHARE-018), 이름은 연결 이름. */
  kind: v.picklist(['owner', 'member', 'room']),
  runs: v.number(),
  gpuSec: v.number(),
  running: v.number(),
});
export type UsageUserDto = v.InferOutput<typeof UsageUserDto>;
export const UsageWorkflowDto = v.object({
  id: v.string(),
  runs: v.number(),
  gpuSec: v.number(),
  running: v.number(),
});
export type UsageWorkflowDto = v.InferOutput<typeof UsageWorkflowDto>;
export const ActiveJobDto = v.object({
  jobId: v.string(),
  owner: v.string(),
  name: v.string(),
  workflow: v.optional(v.string()),
  status: v.picklist(['queued', 'running']),
  progress: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
});
export type ActiveJobDto = v.InferOutput<typeof ActiveJobDto>;
export const UsageDto = v.object({
  since: v.number(),
  users: v.array(UsageUserDto),
  workflows: v.array(UsageWorkflowDto),
  active: v.array(ActiveJobDto),
});
export type UsageDto = v.InferOutput<typeof UsageDto>;

// HOST-007: 실행 전 판정(신호등). go 바로 · wait 대기 · no 불가.
export const RunnableDto = v.object({
  engine: v.string(),
  verdict: v.picklist(['go', 'wait', 'no']),
  reason: v.optional(v.picklist(['vram', 'down', 'queue', 'session', 'ending'])),
  needGb: v.optional(v.number()),
  freeGb: v.optional(v.number()),
  waitSec: v.optional(v.number()),
  leftSec: v.optional(v.number()),
});
export type RunnableDto = v.InferOutput<typeof RunnableDto>;
