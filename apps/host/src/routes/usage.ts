import {
  type ActiveJobDto,
  API,
  FIT_MARGIN,
  type RunnableDto,
  SESSION_WARN_MS,
  sessionLeft,
  type UsageDto,
} from '@bitten/contracts';
import { estimateSec, foldUsage, judgeRunnable, measuredVramGb, type UsageJob } from '@bitten/domain';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import { type Route, route } from '../http/route.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import type { Catalog } from '../model-catalog.ts';
import { splitWorkflowId } from '../workflow-id.ts';
import { getWorkflowDetail } from '../workflows.ts';
import { engineStatuses } from './system.ts';

const OWNER = 'owner';
const ROOM = 'room:';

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

function toActiveJob(
  j: ReturnType<HostDeps['store']['listJobs']>[number],
  owner: string,
  name: string,
  workflow: string | undefined,
): { item: ActiveJobDto; createdAt: number } | undefined {
  if (j.status !== 'queued' && j.status !== 'running') return undefined;
  return {
    createdAt: j.createdAt,
    item: {
      jobId: j.id,
      owner,
      name,
      ...(workflow ? { workflow } : {}),
      status: j.status,
      progress: Math.min(1, Math.max(0, j.progress)),
    },
  };
}

function toUsageJob(
  j: ReturnType<HostDeps['store']['listJobs']>[number],
  owner: string,
  workflow: string | undefined,
): UsageJob {
  return {
    owner,
    engine: j.engine,
    status: j.status,
    ...(workflow ? { workflow } : {}),
    ...(j.startedAt !== undefined ? { startedAt: j.startedAt } : {}),
    ...(j.finishedAt !== undefined ? { finishedAt: j.finishedAt } : {}),
    ...(j.peakVramGb !== undefined ? { peakVramGb: j.peakVramGb } : {}),
  };
}

/** 작업 → 사용 단위 + 지금 대기·진행 중인 작업(한 번 훑기). 내보낸 참여자 작업은 뺀다. */
function usageJobs(store: HostDeps['store']) {
  const members = store.shareMembers.list().filter((m) => !m.revoked);
  // 연결된 방이 맡긴 작업(SHARE-018)은 그 연결 하나를 사람 한 줄처럼 묶음(맡긴 사람은 받은 방이 모름)
  const rooms = store.links.list().map((l) => ({ id: `${ROOM}${l.id}`, name: l.name, jobs: l.jobs ?? [] }));
  const payers = [...members, ...rooms];
  const ownerOf = new Map(payers.flatMap((m) => m.jobs.map((id) => [id, m.id] as const)));
  const nameOf = new Map(payers.map((m) => [m.id, m.name]));
  const jobs: UsageJob[] = [];
  const activeRaw: Array<{ item: ActiveJobDto; createdAt: number }> = [];
  let since = Number.POSITIVE_INFINITY;
  for (const j of store.listJobs()) {
    since = Math.min(since, j.createdAt);
    const owner = j.sealTo ? ownerOf.get(j.id) : OWNER;
    if (!owner) continue;
    const workflow = j.workflow ?? j.custom;
    jobs.push(toUsageJob(j, owner, workflow));
    const active = toActiveJob(j, owner, nameOf.get(owner) ?? OWNER, workflow);
    if (active) activeRaw.push(active);
  }
  activeRaw.sort((a, b) =>
    a.item.status === b.item.status ? a.createdAt - b.createdAt : a.item.status === 'running' ? -1 : 1,
  );
  return { jobs, active: activeRaw.map((a) => a.item), since, nameOf };
}

export const usageRoutes: Route[] = [
  // HOST-007 1~4
  route('GET', API.usage, ({ deps, who }) => {
    if (who.kind !== 'owner') throw new HttpError(403, 'owner only', 'share.notAllowed');
    const { jobs, active, since, nameOf } = usageJobs(deps.store);
    const body: UsageDto = {
      since: Number.isFinite(since) ? since : deps.now(),
      users: foldUsage(jobs).map((row) => ({
        ...row,
        name: nameOf.get(row.id) ?? OWNER,
        kind: row.id === OWNER ? 'owner' : row.id.startsWith(ROOM) ? 'room' : 'member',
      })),
      workflows: foldUsage(jobs, (j) => j.workflow),
      active,
    };
    return { json: body };
  }),

  // JOB-005 8: 방장이 참여자 작업 하나만 취소(방장 자기 작업은 기존 API.jobCancel 사용 → 404).
  route('POST', API.shareJobCancel, async ({ deps, who, params, share }) => {
    if (who.kind !== 'owner') throw new HttpError(403, 'owner only', 'share.notAllowed');
    const id = params.id ?? '';
    const member = deps.store.shareMembers.list().find((m) => m.jobs.includes(id));
    if (!member) throw new HttpError(404, 'job not found', 'request.invalid');
    await cancelJob(deps.store, deps.engines, id);
    share.note('cancel', member.id, id);
    return { status: 204 };
  }),

  // HOST-007 4~5
  route('GET', API.runnable, async ({ deps, params, url, catalog }) => {
    const engineId = url.searchParams.get('engine') ?? splitWorkflowId(params.workflowId ?? '')?.engineId ?? '';
    const engine = (await engineStatuses(deps.engines)).find((e) => e.id === engineId);
    const modelBytes = await modelBytesOf({ deps, catalog }, params.workflowId ?? '', engineId);
    const workflowId = params.workflowId || undefined;
    const { jobs } = usageJobs(deps.store);
    const avg = estimateSec(jobs, engineId, workflowId);
    const needGb = measuredVramGb(jobs, workflowId);
    const endsAt = engine?.endsAt;
    const verdict = judgeRunnable({
      engineUp: engine?.state === 'up',
      ...(endsAt !== undefined ? { sessionLeftSec: sessionLeft(endsAt, deps.now()).leftMs / 1000 } : {}),
      warnSec: SESSION_WARN_MS / 1000,
      ...(engine?.vram ? { vramGb: engine.vram.total } : {}),
      ...(needGb !== undefined ? { needGb } : {}),
      ...(modelBytes ? { modelBytes } : {}),
      margin: FIT_MARGIN,
      queue: engine?.queue ?? 0,
      ...(avg !== undefined ? { avgSec: avg } : {}),
    });
    const body: RunnableDto = { engine: engineId, ...verdict };
    return { json: body };
  }),
];
