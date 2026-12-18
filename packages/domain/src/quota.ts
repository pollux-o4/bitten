// SHARE-017: 참여자 사용 한도 판정 하나.
export interface MemberQuota {
  readonly maxRuns?: number;
  readonly until?: number;
}
export type QuotaVerdict = 'ok' | 'expired' | 'exhausted';

/** want: 이번 요청이 만들 작업 수(기본 1). 남은 횟수를 넘으면 exhausted. */
export function quotaVerdict(quota: MemberQuota | undefined, runs: number, now: number, want = 1): QuotaVerdict {
  if (!quota) return 'ok';
  if (quota.until !== undefined && now >= quota.until) return 'expired';
  if (quota.maxRuns !== undefined && runs + want > quota.maxRuns) return 'exhausted';
  return 'ok';
}
