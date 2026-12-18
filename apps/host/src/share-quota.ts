import type { MemberQuota } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { AuditRecord, MemberRecord } from './share-records.ts';
import type { Store } from './store.ts';

type AuditFn = (kind: AuditRecord['kind'], extra?: Partial<Pick<AuditRecord, 'member' | 'ref'>>) => void;

function runsOf(store: Store, m: MemberRecord): number {
  return m.jobs.filter((id) => {
    const s = store.getJob(id)?.status;
    return Boolean(s && s !== 'failed' && s !== 'canceled');
  }).length;
}

function setMemberQuota(
  store: Store,
  audit: AuditFn,
  id: string,
  quota: { maxRuns?: number | undefined; until?: number | undefined },
): void {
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
    runsOf: (m: MemberRecord): number => runsOf(store, m),
    setQuota: (id: string, quota: { maxRuns?: number | undefined; until?: number | undefined }): void =>
      setMemberQuota(store, audit, id, quota),
  };
}
