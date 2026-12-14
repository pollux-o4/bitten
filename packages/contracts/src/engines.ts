// 엔진 상태·등록·저장 공간(HOST).
import * as v from 'valibot';
import { Id, Name } from './common.ts';

/** HOST-001: 메모리 사용량(GB). */
const MemoryDto = v.object({ used: v.number(), total: v.number() });

/** HOST-001: 엔진(ComfyUI 서버) 하나의 상태. */
export const EngineDto = v.object({
  id: v.string(),
  label: v.string(),
  state: v.picklist(['up', 'starting', 'down']),
  device: v.optional(v.string()),
  queue: v.pipe(v.number(), v.integer(), v.minValue(0)),
  vram: v.optional(MemoryDto),
  /**
   * JOB-002 엔진 점유: 보는 사람이 아닌 누가 지금 이 엔진으로 만드는 중인지와 단계만.
   * 프롬프트·워크플로·미리보기는 담지 않는다. 내 작업이 돌고 있으면 없다(내 결과 칸이 보인다).
   */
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

/** HOST-001: ram은 host가 돌아가는 기기의 시스템 메모리(엔진들이 같은 기기라 엔진마다 두지 않는다). */
export const HealthDto = v.object({ ok: v.boolean(), engines: v.array(EngineDto), ram: v.optional(MemoryDto) });
export type HealthDto = v.InferOutput<typeof HealthDto>;

/** HOST-003: 디스크를 가리키는 이름표. id는 장치 번호(같으면 같은 디스크), name은 볼륨 이름. */
export const DiskRefDto = v.object({ id: v.string(), name: v.string() });
export type DiskRefDto = v.InferOutput<typeof DiskRefDto>;
/** HOST-003: 엔진 모델 폴더가 놓인 디스크의 용량(바이트). */
export const DiskDto = v.object({
  ...DiskRefDto.entries,
  engine: v.string(),
  label: v.string(),
  total: v.number(),
  free: v.number(),
});
export type DiskDto = v.InferOutput<typeof DiskDto>;
/** HOST-003: 모델이 실제로 놓인 폴더(링크 해제)와 그 안 모델 파일의 합. 같은 파일은 한 번만 센다. */
export const ModelRootDto = v.object({ path: v.string(), disk: v.string(), bytes: v.number(), files: v.number() });
export type ModelRootDto = v.InferOutput<typeof ModelRootDto>;
/** HOST-003: 설정 요약. 파일 목록은 담지 않는다(목록은 model-files, 종류별 합은 model-kinds). */
export const StorageDto = v.object({
  disks: v.array(DiskDto),
  roots: v.array(ModelRootDto),
  /** 모델 파일 수와 크기 합(크기를 아는 파일만). */
  files: v.number(),
  bytes: v.number(),
  /** 크기를 모르는 파일 수(엔진이 다른 기기). */
  unknown: v.number(),
  /** 모델 목록을 받지 못한 엔진 id. */
  unreadable: v.array(v.string()),
  /** 상한에 걸려 일부만 담겼다. */
  truncated: v.boolean(),
});
export type StorageDto = v.InferOutput<typeof StorageDto>;

const EngineUrl = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^https?:\/\/[^\s/$.?#].[^\s]*$/i, 'http:// 또는 https:// 주소만 가능'),
  v.maxLength(256),
);

/** HOST-001: 설정에서 관리하는 ComfyUI 엔진 연결 정보. 모든 엔진은 추가·수정·삭제할 수 있다. */
export const EngineConfigDto = v.object({
  id: Id,
  label: Name,
  url: v.string(),
});
export type EngineConfigDto = v.InferOutput<typeof EngineConfigDto>;

/** HOST-004: 같은 PC의 기본 포트에서 응답한 ComfyUI(아직 등록 안 됨). */
export const DiscoveredEngineDto = v.object({
  url: v.string(),
  device: v.optional(v.string()),
  version: v.optional(v.string()),
});
export type DiscoveredEngineDto = v.InferOutput<typeof DiscoveredEngineDto>;

export const CreateEngineDto = v.object({
  label: Name,
  url: EngineUrl,
});
export type CreateEngineDto = v.InferInput<typeof CreateEngineDto>;

export const PatchEngineDto = v.object({
  label: v.optional(Name),
  url: v.optional(EngineUrl),
});
export type PatchEngineDto = v.InferInput<typeof PatchEngineDto>;
