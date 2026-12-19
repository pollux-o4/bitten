import * as v from 'valibot';

export const AssetLocation = v.picklist(['library', 'trash', 'vault']);
export type AssetLocation = v.InferOutput<typeof AssetLocation>;

export const AssetFileSize = v.picklist(['original', 'view', 'thumb']);
export type AssetFileSize = v.InferOutput<typeof AssetFileSize>;

export const AssetMedia = v.picklist(['image', 'audio']);
export type AssetMedia = v.InferOutput<typeof AssetMedia>;

export const AssetDto = v.object({
  id: v.string(),
  jobId: v.string(),
  prompt: v.string(),
  /** GEN-001 실제 프롬프트: 인핸서 등을 거쳐 실제 들어간 프롬프트. 요청과 같거나 모르면 없음. */
  usedPrompt: v.optional(v.string()),
  model: v.string(),
  width: v.number(),
  height: v.number(),
  seed: v.number(),
  createdAt: v.number(),
  favorite: v.boolean(),
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  location: AssetLocation,
  trashedAt: v.optional(v.number()),
  name: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  origin: v.optional(v.picklist(['bitten', 'comfyui'])),
  /** GAL-001 7: 없으면 그림. 소리는 width·height가 0이고 썸네일은 소리 그림(SVG). */
  media: v.optional(AssetMedia),
  /** 원본 MIME(소리만). 원본 파일 응답의 content-type 정본. */
  mime: v.optional(v.string()),
  /** 길이(초). 파일 머리에서 읽을 수 있을 때만. */
  duration: v.optional(v.number()),
});
export type AssetDto = v.InferOutput<typeof AssetDto>;

export const AssetListItemDto = v.object({
  ...AssetDto.entries,
  jobId: v.optional(v.string(), ''),
  favorite: v.optional(v.boolean(), false),
  location: v.optional(AssetLocation, 'library'),
});
export type AssetListItemDto = v.InferInput<typeof AssetListItemDto>;

export const PatchAssetDto = v.object({
  favorite: v.optional(v.boolean()),
  name: v.optional(v.pipe(v.string(), v.maxLength(200))),
  tags: v.optional(v.array(v.pipe(v.string(), v.maxLength(50)))),
});
export const AssetIdsDto = v.object({ ids: v.pipe(v.array(v.string()), v.minLength(1), v.maxLength(1000)) });
export type AssetIdsDto = v.InferInput<typeof AssetIdsDto>;
export const TRASH_RETENTION_DAYS = 30;
export type PatchAssetDto = v.InferInput<typeof PatchAssetDto>;

/** 결과 파일 MIME → 확장자(받기·공유·피드 첨부 이름의 정본). 모르는 MIME은 png(옛 그림 기본). */
const EXT: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/flac': 'flac',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
};
export const fileExt = (type: string | undefined): string => EXT[type ?? ''] ?? 'png';
export const assetFileName = (a: Pick<AssetDto, 'id' | 'mime'>): string => `bitten-${a.id}.${fileExt(a.mime)}`;
