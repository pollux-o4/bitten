import { describe, expect, it } from 'vitest';
import { etaOf } from './eta.ts';

describe('JOB-002 남은 시간', () => {
  it('job_002_eta_unknown_until_a_step_is_observed_after_start', () => {
    expect(etaOf({ step: 0, steps: 8 }, undefined, 1000)).toBeUndefined();
    expect(etaOf({ step: 2, steps: 8 }, { step: 2, at: 1000 }, 1000)).toBeUndefined();
  });
  it('job_002_eta_uses_observed_rate_and_rounds_up', () => {
    // 2단계→4단계에 2초: 단계당 1초, 남은 4단계 = 4초.
    expect(etaOf({ step: 4, steps: 8 }, { step: 2, at: 1000 }, 3000)).toBe(4);
    expect(etaOf({ step: 3, steps: 8 }, { step: 1, at: 0 }, 2500)).toBe(7); // 1.25초×5=6.25 → 7
  });
  it('job_002_eta_is_zero_at_last_step', () => {
    expect(etaOf({ step: 8, steps: 8 }, { step: 1, at: 0 }, 7000)).toBe(0);
  });
});
