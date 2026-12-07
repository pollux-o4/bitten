import { describe, expect, it } from 'vitest';
import { toGB } from './units.ts';

describe('HOST-001 단위', () => {
  it('host_001_gb: 2^30 바이트 = 1GB, 소수 한 자리로 반올림', () => {
    expect(toGB(2 ** 30)).toBe(1);
    expect(toGB(32_491_266_048)).toBe(30.3);
    expect(toGB(0)).toBe(0);
  });
});
