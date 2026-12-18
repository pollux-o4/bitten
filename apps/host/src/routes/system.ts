import type { EngineDto, HealthDto } from '@bitten/contracts';
import { API } from '@bitten/contracts';
import { toGB } from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { isLoopbackEngineUrl } from '../gpu-runtime.ts';
import { type Route, route } from '../http/route.ts';
import { enginesFor } from '../jobs/view.ts';
import { summarize } from '../model-catalog.ts';
import { getSpace } from '../space.ts';
import type { JobRecord, Store } from '../store.ts';

function recordPeakVram(store: Store, active: readonly JobRecord[], engines: readonly EngineDto[]): void {
  const usedByEngine = new Map(engines.flatMap((e) => (e.vram ? [[e.id, e.vram.used] as const] : [])));
  for (const job of active) {
    if (job.status !== 'running') continue;
    const used = usedByEngine.get(job.engine);
    if (used !== undefined && used > (job.peakVramGb ?? 0)) {
      store.saveJob({ ...job, peakVramGb: used });
    }
  }
}

// HOST-001 · HOST-007
export const engineStatuses = (
  engines: EngineSource,
  gpuUtil?: () => Promise<number | undefined>,
): Promise<EngineDto[]> =>
  Promise.all(
    engines.list().map(async (e) => {
      try {
        const { instance: _instance, ...h } = await e.health(); // 지문은 host 내부 판정용
        const util = gpuUtil && isLoopbackEngineUrl(e.url) ? await gpuUtil() : undefined;
        return { id: e.id, label: e.label, ...h, ...(util !== undefined ? { gpuUtil: util } : {}) };
      } catch {
        return { id: e.id, label: e.label, state: 'down' as const, queue: 0 };
      }
    }),
  );

export const systemRoutes: Route[] = [
  route('GET', API.health, async ({ deps }) => {
    const rawEngines = await engineStatuses(deps.engines, deps.gpuUtil);
    const activeJobs = deps.store.listActiveJobs();
    recordPeakVram(deps.store, activeJobs, rawEngines);
    const engines = enginesFor(rawEngines, activeJobs, deps.store.shareMembers.list(), {
      kind: 'owner',
    });
    const { total, free } = deps.memory();
    const ram = { used: toGB(total - free), total: toGB(total) };
    const body: HealthDto = {
      ok: engines.some((e) => e.state === 'up'),
      engines,
      ram,
      ...(deps.session ? { session: deps.session } : {}),
    };
    return { json: body };
  }),

  // HOST-003
  route('GET', API.storage, async ({ catalog }) => ({ json: summarize(await catalog()) })),
  route('GET', API.space, async ({ deps, catalog }) => ({
    json: await getSpace({
      probe: deps.spaceProbe,
      store: deps.store,
      catalog,
      lowThresholdBytes: deps.lowSpaceBytes,
    }),
  })),
  // UI-008
  route('GET', API.remote, async ({ deps }) => ({ json: await deps.remote() })),
  // MCP-001 4
  route('GET', API.mcpStatus, ({ mcpStatus }) => ({ json: mcpStatus() })),
];
