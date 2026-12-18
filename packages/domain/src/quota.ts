// SHARE-017: 참여자 사용 한도 판정 하나. 한도 = 측정기(횟수·GPU 분) × 창(전체·최근 24시간) × 기한.
export interface MemberQuota {
  readonly maxRuns?: number;
  readonly maxGpuMin?: number;
  /** 'day'면 최근 24시간만 센다(시간대에 기대지 않는 굴러가는 창). 없으면 전체. */
  readonly per?: 'day';
  readonly until?: number;
}
/** 센 작업 하나(실패·취소 제외). 진행 중이면 finishedAt 없음 → now까지 GPU 시간으로 친다. */
export interface QuotaUse {
  readonly at: number;
  readonly startedAt?: number;
  readonly finishedAt?: number;
}
export type QuotaVerdict = 'ok' | 'expired' | 'exhausted';
export const DAY_MS = 86_400_000;

export interface QuotaTally {
  readonly runs: number;
  readonly gpuMin: number;
}

/** 창 안 사용량 한 번 훑기 O(n). */
export function tallyQuota(quota: MemberQuota | undefined, uses: Iterable<QuotaUse>, now: number): QuotaTally {
  const from = quota?.per === 'day' ? now - DAY_MS : Number.NEGATIVE_INFINITY;
  let runs = 0;
  let gpuMs = 0;
  for (const u of uses) {
    if (u.at < from) continue;
    runs += 1;
    if (u.startedAt !== undefined) gpuMs += Math.max(0, (u.finishedAt ?? now) - u.startedAt);
  }
  return { runs, gpuMin: gpuMs / 60_000 };
}

/** want: 이번 요청이 만들 작업 수(기본 1). 남은 횟수를 넘거나 GPU 분을 다 썼으면 exhausted. */
export function quotaVerdict(quota: MemberQuota | undefined, used: QuotaTally, now: number, want = 1): QuotaVerdict {
  if (!quota) return 'ok';
  if (quota.until !== undefined && now >= quota.until) return 'expired';
  if (quota.maxRuns !== undefined && used.runs + want > quota.maxRuns) return 'exhausted';
  if (quota.maxGpuMin !== undefined && used.gpuMin >= quota.maxGpuMin) return 'exhausted';
  return 'ok';
}
