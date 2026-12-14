// HOST-004 · SHARE-008: 어느 엔진으로 만들지. 방장·참여자가 같은 규칙을 쓴다(SSoT).
import type { EngineDto } from '@bitten/contracts';
import { engineName } from './metrics';

/** 1대 이하면 고를 것이 없다(host_004_one_engine_has_no_picker). */
export const needsPicker = (engines: readonly EngineDto[]) => engines.length > 1;

/** 켜진 엔진 중 대기열이 가장 짧은 것(같으면 앞의 것). 켜진 것이 없으면 undefined. O(n). */
function leastBusy(engines: readonly EngineDto[]): string | undefined {
  let best: EngineDto | undefined;
  for (const e of engines) if (e.state === 'up' && (!best || e.queue < best.queue)) best = e;
  return best?.id;
}

/** 고른 것이 아직 켜져 있으면 그대로, 아니면 가장 한가한 것. */
export const keepOrPick = (engines: readonly EngineDto[], chosen?: string) =>
  engines.some((e) => e.id === chosen && e.state === 'up') ? chosen : leastBusy(engines);

/** 엔진 id → 화면 이름(GPU 이름 우선). 목록에 없으면 id 그대로. */
export const labelOf = (engines: readonly EngineDto[], id: string) => {
  const e = engines.find((x) => x.id === id);
  return e ? engineName(e) : id;
};
