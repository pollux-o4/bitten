import { type MemberQuota, type QuotaTally, type QuotaUse, tallyQuota } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { AuditRecord, MemberRecord } from './share-records.ts';
import type { Store } from './store.ts';

type AuditFn = (kind: AuditRecord['kind'], extra?: Partial<Pick<AuditRecord, 'member' | 'ref'>>) => void;

type QuotaInput = {
  maxRuns?: number | undefined;
  maxGpuMin?: number | undefined;
  per?: 'day' | undefined;
  until?: number | undefined;
};

function tallyOf(store: Store, m: MemberRecord, now: number): QuotaTally {
  const uses: QuotaUse[] = [];
  for (const id of m.jobs) {
    const j = store.getJob(id);
    if (!j || j.status === 'failed' || j.status === 'canceled') continue;
    uses.push({
      at: j.createdAt,
      ...(j.startedAt !== undefined ? { startedAt: j.startedAt } : {}),
      ...(j.finishedAt !== undefined ? { finishedAt: j.finishedAt } : {}),
    });
  }
  return tallyQuota(m.quota, uses, now);
}

function setMemberQuota(store: Store, audit: AuditFn, id: string, quota: QuotaInput): void {
  const m = store.shareMembers.get(id);
  if (!m || m.revoked) throw new HttpError(404, 'member not found', 'share.memberNotFound');
  const { quota: _old, ...rest } = m;
  const next = Object.fromEntries(Object.entries(quota).filter(([, v]) => v !== undefined)) as MemberQuota;
  const empty = Object.keys(next).length === 0;
  store.shareMembers.save(empty ? rest : { ...rest, quota: next });
  audit('quota', { member: id, ref: empty ? 'clear' : JSON.stringify(next) });
}

export function quotaActions(store: Store, audit: AuditFn) {
  return {
    tallyOf: (m: MemberRecord, now: number): QuotaTally => tallyOf(store, m, now),
    /** 목록 표시용: 창 안 횟수와 GPU 분(소수 첫째 자리). */
    usedOf: (m: MemberRecord, now: number) => {
      const t = tallyOf(store, m, now);
      return { runs: t.runs, gpuMin: Math.round(t.gpuMin * 10) / 10 };
    },
    setQuota: (id: string, quota: QuotaInput): void => setMemberQuota(store, audit, id, quota),
  };
}
