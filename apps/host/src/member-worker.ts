// SHARE-018 33~36: 참여자 일꾼 제공·승인·회수·만료·퇴장 정리.
import { randomUUID } from 'node:crypto';
import { type MemberWorkerDto, type MemberWorkerOfferDto, parseWorkerCode } from '@bitten/contracts';
import type { HostDeps } from './deps.ts';
import { HttpError } from './errors.ts';
import { admitEngine, registerEngine } from './routes/engines.ts';
import { refreshWorkerTokens } from './worker-tokens.ts';

export interface MemberWorkerRecord {
  id: string;
  memberId: string;
  provider: string;
  url: string;
  token: string;
  endsAt?: number;
  status: 'pending' | 'active';
  engineId?: string;
  createdAt: number;
}

const MEMBER_WORKER_LIMIT = 2;

type CleanupDeps = Pick<HostDeps, 'store' | 'engines' | 'workerTokensPath'>;

function toDto(rec: MemberWorkerRecord): MemberWorkerDto {
  return {
    id: rec.id,
    status: rec.status,
    provider: rec.provider,
    ...(rec.endsAt !== undefined ? { endsAt: rec.endsAt } : {}),
  };
}

function removeRecords(deps: CleanupDeps, targets: readonly MemberWorkerRecord[]): void {
  if (!targets.length) return;
  for (const rec of targets) {
    if (rec.engineId) {
      deps.store.engines.remove(rec.engineId);
      deps.engines.remove(rec.engineId);
    }
    deps.store.memberWorkers.remove(rec.id);
  }
  refreshWorkerTokens(deps);
}

/** endsAt이 지난 참여자 일꾼을 엔진 등록부·토큰 표와 함께 정리한다. */
function pruneExpiredMemberWorkers(deps: Required<HostDeps>): void {
  const now = deps.now();
  const expired = deps.store.memberWorkers.list().filter((w) => w.endsAt !== undefined && w.endsAt <= now);
  removeRecords(deps, expired);
}

/** 참여자가 나가거나 내보내지면 보탠 일꾼을 모두 삭제하고 토큰을 폐기한다. */
export function removeMemberWorkersForMember(deps: CleanupDeps, memberId: string): void {
  const owned = deps.store.memberWorkers.list().filter((w) => w.memberId === memberId);
  removeRecords(deps, owned);
}

export async function offerMemberWorker(
  deps: Required<HostDeps>,
  member: { id: string; name: string },
  dto: MemberWorkerOfferDto,
): Promise<MemberWorkerDto> {
  pruneExpiredMemberWorkers(deps);
  const owned = deps.store.memberWorkers.list().filter((w) => w.memberId === member.id);
  if (owned.length >= MEMBER_WORKER_LIMIT) {
    throw new HttpError(429, `at most ${MEMBER_WORKER_LIMIT} workers per member`, 'request.invalid');
  }
  const parsed = parseWorkerCode(dto.code);
  if (!parsed) throw new HttpError(400, 'invalid worker code', 'request.invalid');
  if (parsed.endsAt !== undefined && parsed.endsAt <= deps.now()) {
    throw new HttpError(400, 'worker code expired', 'request.invalid');
  }
  const id = `mw-${randomUUID().slice(0, 8)}`;
  await admitEngine(deps, {
    id,
    label: member.name,
    url: parsed.url,
    role: 'worker',
    token: parsed.token,
    ...(parsed.endsAt !== undefined ? { endsAt: parsed.endsAt } : {}),
  });
  const rec: MemberWorkerRecord = {
    id,
    memberId: member.id,
    provider: member.name,
    url: parsed.url,
    token: parsed.token,
    ...(parsed.endsAt !== undefined ? { endsAt: parsed.endsAt } : {}),
    status: 'pending',
    createdAt: deps.now(),
  };
  deps.store.memberWorkers.save(rec);
  return toDto(rec);
}

export function listMemberWorkers(deps: Required<HostDeps>, memberId?: string): MemberWorkerDto[] {
  pruneExpiredMemberWorkers(deps);
  const all = deps.store.memberWorkers.list();
  const filtered = memberId === undefined ? all : all.filter((w) => w.memberId === memberId);
  return filtered.map(toDto);
}

export async function approveMemberWorker(deps: Required<HostDeps>, id: string): Promise<MemberWorkerDto> {
  pruneExpiredMemberWorkers(deps);
  const rec = deps.store.memberWorkers.get(id);
  if (!rec) throw new HttpError(404, 'worker not found', 'engine.gone');
  if (rec.status === 'active') return toDto(rec);
  const engine = await registerEngine(deps, {
    label: rec.provider,
    url: rec.url,
    role: 'worker',
    token: rec.token,
    ...(rec.endsAt !== undefined ? { endsAt: rec.endsAt } : {}),
  });
  const next: MemberWorkerRecord = { ...rec, status: 'active', engineId: engine.id };
  deps.store.memberWorkers.save(next);
  return toDto(next);
}

export function deleteMemberWorker(deps: Required<HostDeps>, id: string, memberId?: string): void {
  pruneExpiredMemberWorkers(deps);
  const rec = deps.store.memberWorkers.get(id);
  if (!rec || (memberId !== undefined && rec.memberId !== memberId)) {
    throw new HttpError(404, 'worker not found', 'engine.gone');
  }
  removeRecords(deps, [rec]);
}
