// HOST-004 · SHARE-008
import type { EngineDto } from '@bitten/contracts';
import { engineName } from './metrics';

export const needsPicker = (engines: readonly EngineDto[]) => engines.length > 1;

function leastBusy(engines: readonly EngineDto[]): string | undefined {
  let best: EngineDto | undefined;
  for (const e of engines) if (e.state === 'up' && (!best || e.queue < best.queue)) best = e;
  return best?.id;
}

export const keepOrPick = (engines: readonly EngineDto[], chosen?: string) =>
  engines.some((e) => e.id === chosen && e.state === 'up') ? chosen : leastBusy(engines);

export const labelOf = (engines: readonly EngineDto[], id: string) => {
  const e = engines.find((x) => x.id === id);
  return e ? engineName(e) : id;
};
