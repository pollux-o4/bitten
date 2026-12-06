import { describe, expect, it } from 'vitest';
import type { Aspect } from './index.ts';
import { sizeFor } from './size.ts';

const TARGET_AREA = 1048576;
const ALL_ASPECTS: readonly Aspect[] = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9'];

describe('SIZE-001 sizeFor', () => {
  it('size_001_square_is_1024', () => {
    expect(sizeFor('1:1')).toEqual({ width: 1024, height: 1024 });
  });

  it.each(ALL_ASPECTS)('size_001_aspect_%s_constraints', (aspect) => {
    const { width, height } = sizeFor(aspect);
    expect(width % 64).toBe(0);
    expect(height % 64).toBe(0);

    const area = width * height;
    expect(area).toBeGreaterThanOrEqual(TARGET_AREA * 0.94);
    expect(area).toBeLessThanOrEqual(TARGET_AREA * 1.06);

    const [rw = 1, rh = 1] = aspect.split(':').map(Number);
    if (rw === rh) {
      expect(width).toBe(height);
    } else if (rw < rh) {
      expect(width).toBeLessThan(height);
    } else {
      expect(width).toBeGreaterThan(height);
    }
  });
});
