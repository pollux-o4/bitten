import * as v from 'valibot';
import { Id } from './common.ts';

export const ASPECTS = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9'] as const;
export const Aspect = v.picklist(ASPECTS);
export type Aspect = v.InferOutput<typeof Aspect>;

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'canceled'] as const;
export const isActive = (job: { status: (typeof JOB_STATUSES)[number] }) =>
  job.status === 'queued' || job.status === 'running';

export const UploadDto = v.object({ id: v.string(), width: v.number(), height: v.number() });
export type UploadDto = v.InferOutput<typeof UploadDto>;

export const ImageInput = v.union([
  v.strictObject({ asset: Id }),
  v.strictObject({ upload: Id }),
  v.strictObject({ engineInput: v.pipe(v.string(), v.minLength(1), v.maxLength(255)) }),
]);
export type ImageInput = v.InferOutput<typeof ImageInput>;

export const JobDto = v.object({
  id: v.string(),
  prompt: v.string(),
  model: v.string(),
  aspect: Aspect,
  width: v.number(),
  height: v.number(),
  engine: v.string(),
  status: v.picklist(JOB_STATUSES),
  progress: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
  step: v.optional(v.number()),
  steps: v.optional(v.number()),
  eta: v.optional(v.number()),
  preview: v.optional(v.boolean()),
  error: v.optional(v.string()),
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  workflow: v.optional(v.string()),
  custom: v.optional(v.string()),
  values: v.optional(v.record(v.string(), v.unknown())),
  assetIds: v.array(v.string()),
  createdAt: v.number(),
  ahead: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  /** SHARE-018: 연결된 방에 맡긴 작업. 실패 사유가 어느 방에서 났는지는 origin. */
  link: v.optional(v.object({ id: v.string(), name: v.string(), origin: v.optional(v.picklist(['local', 'peer'])) })),
});
export type JobDto = v.InferOutput<typeof JobDto>;
