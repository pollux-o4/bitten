import * as v from 'valibot';

export const OfficialState = v.picklist(['new', 'deleted', 'update', 'modified', 'current']);
export type OfficialState = v.InferOutput<typeof OfficialState>;

export const OfficialWorkflowDto = v.object({
  path: v.string(),
  title: v.string(),
  state: OfficialState,
  thumb: v.optional(v.string()),
  group: v.optional(v.string()),
  kind: v.optional(v.string()),
  description: v.optional(v.string()),
  api: v.optional(v.boolean()),
  ko: v.optional(
    v.object({
      title: v.optional(v.string()),
      description: v.optional(v.string()),
      group: v.optional(v.string()),
    }),
  ),
  usage: v.optional(v.number()),
  tags: v.optional(v.array(v.string())),
  families: v.optional(v.array(v.string())),
  date: v.optional(v.string()),
  size: v.optional(v.number()),
  models: v.array(
    v.object({
      name: v.string(),
      size: v.optional(v.number()),
      license: v.optional(v.string()),
      url: v.optional(v.string()),
      directory: v.optional(v.string()),
      present: v.optional(v.boolean()),
      linked: v.optional(v.string()),
      found: v.optional(v.string()),
    }),
  ),
});
export type OfficialWorkflowDto = v.InferOutput<typeof OfficialWorkflowDto>;

export const OfficialSyncDto = v.object({ paths: v.pipe(v.array(v.string()), v.minLength(1)) });
export type OfficialSyncDto = v.InferInput<typeof OfficialSyncDto>;

export const ModelDownloadDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  url: v.pipe(v.string(), v.startsWith('https://')),
  directory: v.pipe(v.string(), v.minLength(1)),
});
export type ModelDownloadDto = v.InferInput<typeof ModelDownloadDto>;

export const ModelDownloadCancelDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  directory: v.pipe(v.string(), v.minLength(1)),
});
export type ModelDownloadCancelDto = v.InferInput<typeof ModelDownloadCancelDto>;

export const ModelDownloadState = v.object({
  engine: v.string(),
  name: v.string(),
  directory: v.string(),
  received: v.number(),
  total: v.number(),
  status: v.picklist(['running', 'done', 'failed']),
});
export type ModelDownloadState = v.InferOutput<typeof ModelDownloadState>;

export const ModelLinkDto = v.object({
  name: v.pipe(v.string(), v.minLength(1)),
  file: v.nullable(v.pipe(v.string(), v.minLength(1))),
});
export type ModelLinkDto = v.InferInput<typeof ModelLinkDto>;

/** WF-002: 템플릿 모델 크기(받기 전에도 원격 주소에서 읽음). 모르는 크기는 뺀다. */
export const OfficialSizesDto = v.object({ path: v.pipe(v.string(), v.minLength(1)) });
export type OfficialSizesDto = v.InferInput<typeof OfficialSizesDto>;
export const OfficialModelSize = v.object({ name: v.string(), directory: v.string(), size: v.number() });
export type OfficialModelSize = v.InferOutput<typeof OfficialModelSize>;

export type Fit = 'roomy' | 'tight' | 'short';
export interface FitResult {
  readonly fit: Fit;
  /** 가장 큰 모델·전체 합계(GB, 2^30). */
  readonly largest: number;
  readonly total: number;
  /** 비교한 한도(GB): 가장 큰 모델↔GPU(없으면 RAM이 대신), 전체↔RAM(모르면 없음). */
  readonly vram: number;
  readonly ram: number | undefined;
}
const GIB = 2 ** 30;
/** 여유분: 실행 중 활성값·다른 프로그램 몫. */
export const FIT_MARGIN = 1.2;
/**
 * WF-002 구동 적절성: ComfyUI는 단계마다 모델을 올리고 내리므로 VRAM은 가장 큰 모델, RAM은 전체 합계를 본다.
 * 크기를 하나라도 모르거나 메모리를 모르면 판정하지 않는다. VRAM이 없으면(통합 메모리·CPU) RAM이 대신한다.
 */
export function fitOf(
  sizes: readonly (number | undefined)[],
  hw: { readonly vram?: number | undefined; readonly ram?: number | undefined },
): FitResult | undefined {
  if (!sizes.length || sizes.some((s) => s === undefined)) return undefined;
  const gb = (sizes as number[]).map((s) => s / GIB);
  const largest = Math.max(...gb);
  const total = gb.reduce((a, b) => a + b, 0);
  const vram = hw.vram ?? hw.ram;
  if (vram === undefined) return undefined;
  const ram = hw.ram;
  const out = (fit: Fit): FitResult => ({ fit, largest, total, vram, ram });
  if (ram !== undefined && total > ram) return out('short');
  if (largest * FIT_MARGIN <= vram && (ram === undefined || total * FIT_MARGIN <= ram)) return out('roomy');
  return out('tight');
}
