import * as v from 'valibot';
import { Id, Name } from './common.ts';

const MemoryDto = v.object({ used: v.number(), total: v.number() });

/** HOST-006: worker는 RemoteWorker 노드가 단계를 맡기는 GPU 제공자(Colab 등). bitten 작업 배정 대상 아님(ADR-0041). */
export const EngineRole = v.picklist(['main', 'worker']);
export type EngineRole = v.InferOutput<typeof EngineRole>;
const WorkerToken = v.pipe(v.string(), v.trim(), v.maxLength(256));

export const EngineDto = v.object({
  id: v.string(),
  label: v.string(),
  role: v.optional(EngineRole),
  /** HOST-006: 시간이 정해진 일꾼(Colab)의 세션 끝(epoch ms). */
  endsAt: v.optional(v.number()),
  state: v.picklist(['up', 'starting', 'down']),
  device: v.optional(v.string()),
  queue: v.pipe(v.number(), v.integer(), v.minValue(0)),
  vram: v.optional(MemoryDto),
  gpuUtil: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100))),
  busy: v.optional(
    v.object({
      by: v.picklist(['owner', 'member']),
      name: v.optional(v.string()),
      step: v.optional(v.number()),
      steps: v.optional(v.number()),
    }),
  ),
});
export type EngineDto = v.InferOutput<typeof EngineDto>;

/** HOST-006 7: 시간이 정해진 호스트(Colab 등). endsAt은 epoch ms. */
export const HostSessionDto = v.object({ kind: v.picklist(['colab']), endsAt: v.number() });
export type HostSessionDto = v.InferOutput<typeof HostSessionDto>;
export const HealthDto = v.object({
  ok: v.boolean(),
  engines: v.array(EngineDto),
  ram: v.optional(MemoryDto),
  session: v.optional(HostSessionDto),
});
export type HealthDto = v.InferOutput<typeof HealthDto>;

export const DiskRefDto = v.object({ id: v.string(), name: v.string() });
export type DiskRefDto = v.InferOutput<typeof DiskRefDto>;
export const DiskDto = v.object({
  ...DiskRefDto.entries,
  engine: v.string(),
  label: v.string(),
  total: v.number(),
  free: v.number(),
});
export type DiskDto = v.InferOutput<typeof DiskDto>;
export const ModelRootDto = v.object({ path: v.string(), disk: v.string(), bytes: v.number(), files: v.number() });
export type ModelRootDto = v.InferOutput<typeof ModelRootDto>;
export const StorageDto = v.object({
  disks: v.array(DiskDto),
  roots: v.array(ModelRootDto),
  files: v.number(),
  bytes: v.number(),
  unknown: v.number(),
  unreadable: v.array(v.string()),
  truncated: v.boolean(),
});
export type StorageDto = v.InferOutput<typeof StorageDto>;

const EngineUrl = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, 'http:// 또는 https:// 주소만 가능'),
  v.maxLength(256),
);

export const EngineConfigDto = v.object({
  id: Id,
  label: Name,
  url: v.string(),
  role: v.optional(EngineRole),
});
export type EngineConfigDto = v.InferOutput<typeof EngineConfigDto>;

export const DiscoveredEngineDto = v.object({
  url: v.string(),
  device: v.optional(v.string()),
  version: v.optional(v.string()),
});
export type DiscoveredEngineDto = v.InferOutput<typeof DiscoveredEngineDto>;

export const CreateEngineDto = v.object({
  label: Name,
  url: EngineUrl,
  role: v.optional(EngineRole),
  /** RemoteWorker 토큰 관문(X-RW-Token). 저장만, 응답에 싣지 않음. */
  token: v.optional(WorkerToken),
  endsAt: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});
export type CreateEngineDto = v.InferInput<typeof CreateEngineDto>;

export const PatchEngineDto = v.object({
  label: v.optional(Name),
  url: v.optional(EngineUrl),
  role: v.optional(EngineRole),
  token: v.optional(WorkerToken),
  endsAt: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});
export type PatchEngineDto = v.InferInput<typeof PatchEngineDto>;
