import { describe, expect, it } from 'vitest';
import { DAY_MS, quotaVerdict, tallyQuota } from './quota.ts';

const used = (runs: number, gpuMin = 0) => ({ runs, gpuMin });

describe('share_017_quota_verdict', () => {
  it('share_017_quota_verdict 기한 > 횟수 > GPU 분 순서', () => {
    expect(quotaVerdict(undefined, used(10), 1000)).toBe('ok');
    expect(quotaVerdict({ until: 1000 }, used(0), 1000)).toBe('expired');
    expect(quotaVerdict({ maxRuns: 1, until: 1000 }, used(1), 1000)).toBe('expired');
    expect(quotaVerdict({ maxRuns: 2 }, used(1), 0)).toBe('ok');
    expect(quotaVerdict({ maxRuns: 2 }, used(1), 0, 2)).toBe('exhausted');
    expect(quotaVerdict({ maxGpuMin: 30 }, used(0, 29.9), 0)).toBe('ok');
    expect(quotaVerdict({ maxGpuMin: 30 }, used(0, 30), 0)).toBe('exhausted');
  });

  it('share_017_quota_tally 하루 창은 24시간 전에 만든 작업을 빼고 진행 중 작업은 now까지 GPU 시간으로 센다', () => {
    const now = 10 * DAY_MS;
    const uses = [
      { at: now - DAY_MS - 1, startedAt: now - DAY_MS - 1, finishedAt: now - DAY_MS + 60_000 },
      { at: now - 1000, startedAt: now - 120_000 },
    ];
    expect(tallyQuota(undefined, uses, now)).toEqual({ runs: 2, gpuMin: 180_001 / 60_000 });
    expect(tallyQuota({ per: 'day' }, uses, now)).toEqual({ runs: 1, gpuMin: 2 });
  });
});
