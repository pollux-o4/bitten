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
