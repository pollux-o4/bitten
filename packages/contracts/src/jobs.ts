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

/** EDIT-002: 올린 입력 이미지. 크기는 파일 머리에서 읽는다. */
export const UploadDto = v.object({ id: v.string(), width: v.number(), height: v.number() });
export type UploadDto = v.InferOutput<typeof UploadDto>;

/** EDIT-002: 편집 입력. asset: 갤러리, upload: 기기에서 올림, engineInput: 엔진 input/에 이미 있는 파일 이름(EDIT-002). */
export const ImageInput = v.union([
  v.strictObject({ asset: Id }),
  v.strictObject({ upload: Id }),
  v.strictObject({ engineInput: v.pipe(v.string(), v.minLength(1), v.maxLength(255)) }),
]);
export type ImageInput = v.InferOutput<typeof ImageInput>;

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
  /** WF-002 실행 기록: 워크플로 실행 때 보낸 칸 값(파일 값과 다른 것만). 「이 값으로」 다시 채울 때 쓴다. */
  values: v.optional(v.record(v.string(), v.unknown())),
  assetIds: v.array(v.string()),
  createdAt: v.number(),
  /** JOB-002 대기 사유: 내 작업이 queued일 때 같은 엔진에서 먼저 들어온 대기·실행 작업 수. */
  ahead: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});
export type JobDto = v.InferOutput<typeof JobDto>;
