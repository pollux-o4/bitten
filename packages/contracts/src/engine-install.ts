import * as v from 'valibot';

export const GpuRuntimeDto = v.object({
  vendor: v.picklist(['nvidia', 'amd', 'apple', 'none']), // cfg-001-ok
  vramGiB: v.optional(v.number()),
  route: v.picklist(['win-nvidia-portable', 'mac-desktop', 'guide']), // cfg-001-ok
});
export type GpuRuntimeDto = v.InferOutput<typeof GpuRuntimeDto>;

export const EngineInstallSourceDto = v.object({
  url: v.string(),
  sha256: v.string(),
  bytes: v.number(),
  license: v.literal('GPL-3.0'),
});
export type EngineInstallSourceDto = v.InferOutput<typeof EngineInstallSourceDto>;

export const EngineInstallPlanDto = v.object({
  gpu: GpuRuntimeDto,
  source: v.optional(EngineInstallSourceDto),
});
export type EngineInstallPlanDto = v.InferOutput<typeof EngineInstallPlanDto>;

export const ENGINE_INSTALL_STEPS = ['consent', 'download', 'verify', 'extract', 'register', 'done', 'failed'] as const;

export const EngineInstallStepDto = v.picklist(ENGINE_INSTALL_STEPS);
export type EngineInstallStepDto = v.InferOutput<typeof EngineInstallStepDto>;

export const ENGINE_INSTALL_FAIL_REASONS = [
  'no_consent',
  'no_space',
  'hash_mismatch',
  'download_failed',
  'extract_failed',
] as const;

export const EngineInstallFailReasonDto = v.picklist(ENGINE_INSTALL_FAIL_REASONS);
export type EngineInstallFailReasonDto = v.InferOutput<typeof EngineInstallFailReasonDto>;

export const EngineInstallResultDto = v.union([
  v.object({ ok: v.literal(true) }),
  v.object({ ok: v.literal(false), reason: EngineInstallFailReasonDto }),
]);
export type EngineInstallResultDto = v.InferOutput<typeof EngineInstallResultDto>;

export const EngineInstallStatusDto = v.object({
  state: v.picklist(['idle', 'running', 'done', 'failed']),
  step: v.optional(EngineInstallStepDto),
  detail: v.optional(v.string()),
  result: v.optional(EngineInstallResultDto),
});
export type EngineInstallStatusDto = v.InferOutput<typeof EngineInstallStatusDto>;

export const StartEngineInstallDto = v.object({
  consent: v.boolean(),
  dir: v.pipe(v.string(), v.minLength(1)),
});
export type StartEngineInstallDto = v.InferInput<typeof StartEngineInstallDto>;
