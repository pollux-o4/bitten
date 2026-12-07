import { describe, expect, it } from 'vitest';
import { preflight } from './gpu-guard.ts';

const ok = { up: true, ramFreeGb: 12, swapUsedGb: 2 };

describe('GPU-001 실행 전 점검', () => {
  it('gpu_001_healthy_engine_passes', () => {
    expect(preflight(ok)).toBeUndefined();
    expect(preflight(ok, { ...ok, swapUsedGb: 1.5 })).toBeUndefined(); // 1GB 미만 증가는 허용
  });
  it('gpu_001_down_engine_or_low_ram_stops', () => {
    expect(preflight({ ...ok, up: false })).toMatch(/응답/);
    expect(preflight({ ...ok, ramFreeGb: 7.9 })).toMatch(/RAM/);
  });
  it('gpu_001_swap_growth_since_start_stops', () => {
    expect(preflight({ ...ok, swapUsedGb: 4 }, ok)).toMatch(/스왑/);
  });
});
