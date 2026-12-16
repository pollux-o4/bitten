import type { ComfyPort } from '@bitten/domain';

export interface EngineSource {
  get(id: string): ComfyPort | undefined;
  // HOST-002
  list(): readonly ComfyPort[];
}

export interface EngineRegistry extends EngineSource {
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
