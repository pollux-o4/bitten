import * as v from 'valibot';

export const AssetLocation = v.picklist(['library', 'trash', 'vault']);
export type AssetLocation = v.InferOutput<typeof AssetLocation>;

export const AssetFileSize = v.picklist(['original', 'thumb']);
export type AssetFileSize = v.InferOutput<typeof AssetFileSize>;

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
  task: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  location: AssetLocation,
  trashedAt: v.optional(v.number()),
  name: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  origin: v.optional(v.picklist(['bitten', 'comfyui'])),
});
export type AssetDto = v.InferOutput<typeof AssetDto>;

export const PatchAssetDto = v.object({
  favorite: v.optional(v.boolean()),
  name: v.optional(v.pipe(v.string(), v.maxLength(200))),
  tags: v.optional(v.array(v.pipe(v.string(), v.maxLength(50)))),
});
export const AssetIdsDto = v.object({ ids: v.pipe(v.array(v.string()), v.minLength(1), v.maxLength(1000)) });
export type AssetIdsDto = v.InferInput<typeof AssetIdsDto>;
export const TRASH_RETENTION_DAYS = 30;
export type PatchAssetDto = v.InferInput<typeof PatchAssetDto>;
