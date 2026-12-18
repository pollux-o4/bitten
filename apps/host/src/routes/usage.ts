import { API, FIT_MARGIN, type RunnableDto, SESSION_WARN_MS, sessionLeft, type UsageDto } from '@bitten/contracts';
import { estimateSec, foldUsage, judgeRunnable, type UsageJob } from '@bitten/domain';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import { type Route, route } from '../http/route.ts';
import type { Catalog } from '../model-catalog.ts';
import { splitWorkflowId } from '../workflow-id.ts';
import { getWorkflowDetail } from '../workflows.ts';
import { engineStatuses } from './system.ts';

const OWNER = 'owner';

/** 워크플로 모델 칸의 파일 크기. 하나라도 모르면 없음(VRAM 판정을 건너뛴다, HOST-007 5). */
async function modelBytesOf(ctx: { deps: HostDeps; catalog: () => Promise<Catalog> }, id: string, engine: string) {
  try {
    const detail = await getWorkflowDetail(ctx.deps, id);
    const names = detail.options.filter((o) => o.role === 'model').map((o) => String(o.value));
    if (!names.length) return undefined;
    const bytes = new Map(
      (await ctx.catalog())
        .sorted('name')
        .filter((f) => f.engines.includes(engine))
        .map((f) => [f.name, f.bytes]),
    );
    const sizes = names.map((n) => bytes.get(n));
    return sizes.every((b): b is number => b !== undefined) ? sizes : undefined;
  } catch {
    return undefined;
  }
}

/** 작업 → 사용 단위. 참여자 작업은 그 참여자 id, 내보낸 참여자 작업은 뺀다. */
function usageJobs(store: HostDeps['store']) {
  const members = store.shareMembers.list().filter((m) => !m.revoked);
  const ownerOf = new Map(members.flatMap((m) => m.jobs.map((id) => [id, m.id] as const)));
  const jobs: UsageJob[] = [];
  let since = Number.POSITIVE_INFINITY;
  for (const j of store.listJobs()) {
    since = Math.min(since, j.createdAt);
    const owner = j.sealTo ? ownerOf.get(j.id) : OWNER;
    const workflow = j.workflow ?? j.custom;
    if (owner) {
      jobs.push({
        owner,
        engine: j.engine,
        status: j.status,
        ...(workflow ? { workflow } : {}),
        ...(j.startedAt !== undefined ? { startedAt: j.startedAt } : {}),
        ...(j.finishedAt !== undefined ? { finishedAt: j.finishedAt } : {}),
      });
    }
  }
  return { jobs, since, members };
}

export const usageRoutes: Route[] = [
  // HOST-007 1~3
  route('GET', API.usage, ({ deps, who }) => {
    if (who.kind !== 'owner') throw new HttpError(403, 'owner only', 'share.notAllowed');
    const { jobs, since, members } = usageJobs(deps.store);
    const nameOf = new Map(members.map((m) => [m.id, m.name]));
    const body: UsageDto = {
      since: Number.isFinite(since) ? since : deps.now(),
      users: foldUsage(jobs).map((row) => ({
        ...row,
        name: nameOf.get(row.id) ?? OWNER,
        kind: row.id === OWNER ? 'owner' : 'member',
      })),
      workflows: foldUsage(jobs, (j) => j.workflow),
    };
    return { json: body };
  }),

  // HOST-007 4~5
  route('GET', API.runnable, async ({ deps, params, url, catalog }) => {
    const engineId = url.searchParams.get('engine') ?? splitWorkflowId(params.workflowId ?? '')?.engineId ?? '';
    const engine = (await engineStatuses(deps.engines)).find((e) => e.id === engineId);
    const modelBytes = await modelBytesOf({ deps, catalog }, params.workflowId ?? '', engineId);
    const workflowId = params.workflowId || undefined;
    const avg = estimateSec(usageJobs(deps.store).jobs, engineId, workflowId);
    const verdict = judgeRunnable({
      engineUp: engine?.state === 'up',
      ...(deps.session ? { sessionLeftSec: sessionLeft(deps.session.endsAt, deps.now()).leftMs / 1000 } : {}),
      warnSec: SESSION_WARN_MS / 1000,
      ...(engine?.vram ? { vramGb: engine.vram.total } : {}),
      ...(modelBytes ? { modelBytes } : {}),
      margin: FIT_MARGIN,
      queue: engine?.queue ?? 0,
      ...(avg !== undefined ? { avgSec: avg } : {}),
    });
    const body: RunnableDto = { engine: engineId, ...verdict };
    return { json: body };
  }),
];
