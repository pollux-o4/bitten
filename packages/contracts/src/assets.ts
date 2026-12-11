// 결과 이미지(GAL).
import * as v from 'valibot';

/** library=갤러리, trash=휴지통, vault=비밀 폴더(잠긴 세션엔 안 보임). */
export const AssetLocation = v.picklist(['library', 'trash', 'vault']);
export type AssetLocation = v.InferOutput<typeof AssetLocation>;

/** GAL-001: 파일 크기. thumb = 짧은 변 400px WebP(격자), original = 원본 PNG(뷰어·다운로드). */
export const AssetFileSize = v.picklist(['original', 'thumb']);
export type AssetFileSize = v.InferOutput<typeof AssetFileSize>;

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
  /** EDIT-001: 편집 결과면 작업 id와 원본 에셋·업로드 id. */
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  /** goal-core/m1: 자산 위치 한 값(SSoT). library=갤러리, trash=휴지통(보관 기간 후 영구 삭제). */
  location: AssetLocation,
  /** 휴지통으로 옮긴 시각(location='trash'일 때만). */
  trashedAt: v.optional(v.number()),
  name: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  /** goal-gallery/m5: ComfyUI 편집기에서 직접 만든 결과면 'comfyui'. */
  origin: v.optional(v.picklist(['bitten', 'comfyui'])),
});
export type AssetDto = v.InferOutput<typeof AssetDto>;

export const PatchAssetDto = v.object({
  favorite: v.optional(v.boolean()),
  name: v.optional(v.pipe(v.string(), v.maxLength(200))),
  tags: v.optional(v.array(v.pipe(v.string(), v.maxLength(50)))),
});
/** 여러 장 한 번에(휴지통으로·복구·영구 삭제). */
export const AssetIdsDto = v.object({ ids: v.pipe(v.array(v.string()), v.minLength(1), v.maxLength(1000)) });
export type AssetIdsDto = v.InferInput<typeof AssetIdsDto>;
/** 휴지통 보관 기간(일). 지나면 파일까지 영구 삭제. */
export const TRASH_RETENTION_DAYS = 30;
export type PatchAssetDto = v.InferInput<typeof PatchAssetDto>;
