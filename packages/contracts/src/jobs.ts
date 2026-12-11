// 생성·편집 작업(GEN·EDIT·JOB).
import * as v from 'valibot';
import { Id } from './common.ts';

/** SIZE-001: 비율 프리셋. 해상도는 1MP 고정, host(domain)가 계산한다. */
export const ASPECTS = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9'] as const;
export const Aspect = v.picklist(ASPECTS);
export type Aspect = v.InferOutput<typeof Aspect>;

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'canceled'] as const;
/** 아직 끝나지 않은 작업(대기·진행)인가. */
export const isActive = (job: { status: (typeof JOB_STATUSES)[number] }) =>
  job.status === 'queued' || job.status === 'running';

/** GEN-001: 생성에 쓸 수 있는 모델 프리셋(워크플로 템플릿 하나에 대응). */
export const ModelDto = v.object({ id: v.string(), label: v.string(), steps: v.number() });
export type ModelDto = v.InferOutput<typeof ModelDto>;

/** EDIT-001: 편집 작업(엔진 하나 이상이 모델·LoRA·노드를 모두 가진 것만). */
export const TaskDto = v.object({
  id: v.string(),
  label: v.string(),
  model: v.string(),
  needsReference: v.boolean(),
  needsPrompt: v.boolean(),
});
export type TaskDto = v.InferOutput<typeof TaskDto>;

/** EDIT-002: 올린 입력 이미지. 크기는 파일 머리에서 읽는다. */
export const UploadDto = v.object({ id: v.string(), width: v.number(), height: v.number() });
export type UploadDto = v.InferOutput<typeof UploadDto>;

/** EDIT-002: 편집 입력. asset: 갤러리, upload: 기기에서 올림, engineInput: 엔진 input/에 이미 있는 파일 이름(goal-gallery/m4). */
export const ImageInput = v.union([
  v.strictObject({ asset: Id }),
  v.strictObject({ upload: Id }),
  v.strictObject({ engineInput: v.pipe(v.string(), v.minLength(1), v.maxLength(255)) }),
]);
export type ImageInput = v.InferOutput<typeof ImageInput>;

/** EDIT-001: 편집 요청. 출력 크기는 원본 비율의 1MP(host가 계산). */
export const CreateEditDto = v.object({
  task: v.string(),
  prompt: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(4000)), ''),
  source: ImageInput,
  reference: v.optional(ImageInput),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  seed: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  engine: v.optional(v.string()),
});
export type CreateEditDto = v.InferInput<typeof CreateEditDto>;

/** GEN-001: 생성 요청. seed가 없으면 host가 정한다. */
export const CreateJobDto = v.object({
  prompt: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(4000)),
  model: v.string(),
  aspect: Aspect,
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  seed: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  engine: v.optional(v.string()),
});
export type CreateJobDto = v.InferInput<typeof CreateJobDto>;

/** JOB-001: 작업 상태. progress는 0~1. done이면 assetIds가 결과를 가리킨다. */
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
  /** JOB-002: 실행 중 샘플러 단계, 남은 초, 미리보기 유무(GET /api/jobs/:id/preview). */
  step: v.optional(v.number()),
  steps: v.optional(v.number()),
  eta: v.optional(v.number()),
  preview: v.optional(v.boolean()),
  error: v.optional(v.string()),
  /** EDIT-001: 편집 결과면 작업 id와 원본 에셋·업로드 id. */
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  /** WF-002·CUS-001: 워크플로·커스텀 실행이면 그 id. */
  workflow: v.optional(v.string()),
  custom: v.optional(v.string()),
  assetIds: v.array(v.string()),
  createdAt: v.number(),
});
export type JobDto = v.InferOutput<typeof JobDto>;
