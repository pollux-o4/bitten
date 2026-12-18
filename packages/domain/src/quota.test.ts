import { describe, expect, it } from 'vitest';
import { quotaVerdict } from './quota.ts';

describe('share_017_quota_verdict', () => {
  it('share_017_quota_verdict_none 한도가 없으면 ok', () => {
    expect(quotaVerdict(undefined, 10, 1000)).toBe('ok');
    expect(quotaVerdict({}, 10, 1000)).toBe('ok');
  });

  it('share_017_quota_verdict_expired 기한이 지나면 expired', () => {
    expect(quotaVerdict({ until: 1000 }, 0, 999)).toBe('ok');
    expect(quotaVerdict({ until: 1000 }, 0, 1000)).toBe('expired');
    expect(quotaVerdict({ until: 1000 }, 0, 2000)).toBe('expired');
    // 기한 만료와 횟수 초과가 겹치면 expired 우선
    expect(quotaVerdict({ maxRuns: 1, until: 1000 }, 1, 1000)).toBe('expired');
  });

  it('share_017_quota_verdict_exhausted 횟수를 다 쓰거나 want가 남은 횟수를 넘으면 exhausted', () => {
    expect(quotaVerdict({ maxRuns: 2 }, 0, 1000)).toBe('ok');
    expect(quotaVerdict({ maxRuns: 2 }, 1, 1000)).toBe('ok');
    expect(quotaVerdict({ maxRuns: 2 }, 2, 1000)).toBe('exhausted');
    expect(quotaVerdict({ maxRuns: 2 }, 1, 1000, 2)).toBe('exhausted');
    expect(quotaVerdict({ maxRuns: 2 }, 0, 1000, 2)).toBe('ok');
  });
});
