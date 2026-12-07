// web ↔ host 경계 계약. 런타임 검증 스키마가 타입의 원본이다(명세 docs/specs).
import * as v from 'valibot';

/** SIZE-001: 비율 프리셋. 해상도는 1MP 고정, host(domain)가 계산한다. */
export const ASPECTS = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9'] as const;
export const Aspect = v.picklist(ASPECTS);
export type Aspect = v.InferOutput<typeof Aspect>;

export const JOB_STATUSES = ['queued', 'running', 'done', 'failed', 'canceled'] as const;

/** HOST-001: 엔진(ComfyUI 서버) 하나의 상태. */
export const EngineDto = v.object({
  id: v.string(),
  label: v.string(),
  state: v.picklist(['up', 'starting', 'down']),
  device: v.optional(v.string()),
  queue: v.pipe(v.number(), v.integer(), v.minValue(0)),
});
export type EngineDto = v.InferOutput<typeof EngineDto>;

export const HealthDto = v.object({ ok: v.boolean(), engines: v.array(EngineDto) });
export type HealthDto = v.InferOutput<typeof HealthDto>;

/** GEN-001: 생성에 쓸 수 있는 모델 프리셋(워크플로 템플릿 하나에 대응). */
export const ModelDto = v.object({ id: v.string(), label: v.string(), steps: v.number() });
export type ModelDto = v.InferOutput<typeof ModelDto>;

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
  assetIds: v.array(v.string()),
  createdAt: v.number(),
});
export type JobDto = v.InferOutput<typeof JobDto>;

/** GAL-001: 결과 이미지. 파일은 GET /api/assets/:id/file. */
export const AssetDto = v.object({
  id: v.string(),
  jobId: v.string(),
  prompt: v.string(),
  model: v.string(),
  width: v.number(),
  height: v.number(),
  seed: v.number(),
  createdAt: v.number(),
  favorite: v.boolean(),
});
export type AssetDto = v.InferOutput<typeof AssetDto>;

export const PatchAssetDto = v.object({ favorite: v.optional(v.boolean()) });
export type PatchAssetDto = v.InferInput<typeof PatchAssetDto>;

/**
 * 엔드포인트 표(SSoT). web 클라이언트와 host 라우트가 같은 키를 쓴다.
 * GET  /api/health → HealthDto        GET  /api/models → ModelDto[]
 * POST /api/jobs  (CreateJobDto) → JobDto[]   GET /api/jobs → JobDto[] (최신 순)
 * POST /api/jobs/:id/cancel → JobDto      GET /api/jobs/:id/preview → image/jpeg (JOB-002)
 * GET  /api/events → SSE `jobs` 이벤트(JobDto[], 바뀔 때마다)
 * GET  /api/assets → AssetDto[] (최신 순, 숨김 제외)
 * PATCH /api/assets/:id (PatchAssetDto) → AssetDto   DELETE /api/assets/:id → 204 (숨김, GAL-002)
 * POST /api/assets/:id/restore → AssetDto     GET /api/assets/:id/file → image/png
 */
export const API = {
  health: '/api/health',
  models: '/api/models',
  jobs: '/api/jobs',
  events: '/api/events',
  assets: '/api/assets',
} as const;
