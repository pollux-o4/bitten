// 엔진 등록·저장 공간(HOST-003·HOST-004).
import type { CreateEngineDto, PatchEngineDto } from '@bitten/contracts';
import { api } from '../api';
import { setPrimaryEngine as savePrimaryEngine } from '../engine-prefs';
import { refresh } from './connection';
import { loadLibrary } from './library';
import { attempt } from './outcome';
import { nextEpoch, sameEpoch, state } from './state';

/** 엔진 구성이 바뀌면 엔진에서 온 목록(모델·워크플로·저장소)을 다시 받는다. */
async function reloadAfterEngineChange(): Promise<void> {
  nextEpoch(); // 변경 전에 떠난 새로고침이 새 엔진 구성을 덮지 않게 한다
  state.models = [];
  await refresh();
  await loadLibrary().catch(() => undefined);
  await loadStorage();
}

async function loadStorage() {
  const fresh = sameEpoch();
  try {
    const storage = await api.storage();
    if (!fresh()) return;
    state.storage = storage;
    state.storageError = false;
  } catch {
    if (!fresh()) return;
    state.storage = null; // 지난 값을 남기면 실패 안내와 모순된 목록이 함께 보인다
    state.storageError = true;
  }
}

export const engines = {
  loadStorage,
  /** HOST-004: 엔진 동작은 결과를 돌려주고, 화면이 그 동작 자리에 문구를 보인다. */
  loadEngines: () =>
    attempt(async () => {
      const fresh = sameEpoch();
      const engines = await api.engines();
      // 찾기는 연결이 하나도 없을 때만 한다(이미 쓰는 사람에게 불필요한 요청을 보내지 않는다).
      const discovered = engines.length ? [] : await api.discover().catch(() => []);
      if (!fresh()) return state.engines;
      state.engines = engines;
      state.discovered = discovered;
      return engines;
    }),
  createEngine: (req: CreateEngineDto) =>
    attempt(async () => {
      const e = await api.createEngine(req);
      state.engines = [...state.engines, e];
      state.discovered = [];
      await reloadAfterEngineChange();
      return e;
    }),
  patchEngine: (id: string, req: PatchEngineDto) =>
    attempt(async () => {
      const next = await api.patchEngine(id, req);
      state.engines = state.engines.map((e) => (e.id === next.id ? next : e));
      await reloadAfterEngineChange();
      return next;
    }),
  removeEngine: (id: string) =>
    attempt(async () => {
      await api.removeEngine(id);
      state.engines = state.engines.filter((e) => e.id !== id);
      if (state.engines.length === 0) state.discovered = await api.discover().catch(() => []);
      await reloadAfterEngineChange();
    }),
  setPrimaryEngine: (id: string) => {
    state.primaryEngine = id || 'auto';
    savePrimaryEngine(state.primaryEngine);
  },
};
