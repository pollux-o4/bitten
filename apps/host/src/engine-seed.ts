// HOST-001: BITTEN_ENGINES는 첫 실행 초기값. 한 번 넣은 id는 기억해, 사용자가 지운 엔진을 다시 넣지 않는다.
import type { EngineSpec } from './config.ts';
import type { Store } from './store.ts';

export function seedEngines(store: Store, specs: readonly EngineSpec[], now: () => number): void {
  specs.forEach((spec, i) => {
    if (store.engineSeeds.get(spec.id)) return;
    const at = now() + i; // 같은 시각이면 등록 순서(라우팅 동률 기준)가 흔들리지 않게
    store.transaction(() => {
      if (!store.engines.get(spec.id)) {
        store.engines.save({ id: spec.id, label: spec.id.toUpperCase(), url: spec.baseUrl, createdAt: at });
      }
      store.engineSeeds.save({ id: spec.id, createdAt: at });
    });
  });
}
