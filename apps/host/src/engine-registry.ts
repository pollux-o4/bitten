import type { ComfyPort } from '@bitten/domain';

/** 엔진을 읽기만 하는 쪽(라우팅·조정 루프·워크플로·카탈로그)이 보는 면. */
export interface EngineSource {
  get(id: string): ComfyPort | undefined;
  /** 등록 순서(고정 엔진 먼저 = 동률이면 앞이 주력, HOST-002). 바뀌기 전까지 같은 배열을 돌려준다. */
  list(): readonly ComfyPort[];
}

/** 실행 중 엔진 집합의 정본. host 안에서 엔진을 고치는 곳은 이것 하나다. */
export interface EngineRegistry extends EngineSource {
  /** 같은 id가 있으면 그 자리에서 바꾸고, 없으면 끝에 붙인다. */
  put(engine: ComfyPort): void;
  remove(id: string): boolean;
}

export function createEngineRegistry(initial: readonly ComfyPort[] = []): EngineRegistry {
  const byId = new Map<string, ComfyPort>(initial.map((e) => [e.id, e]));
  let snapshot: readonly ComfyPort[] | undefined;
  return {
    get: (id) => byId.get(id),
    list: () => {
      snapshot ??= [...byId.values()];
      return snapshot;
    },
    put(engine) {
      byId.set(engine.id, engine); // Map.set은 기존 키의 순서를 유지한다
      snapshot = undefined;
    },
    remove(id) {
      const had = byId.delete(id);
      if (had) snapshot = undefined;
      return had;
    },
  };
}
