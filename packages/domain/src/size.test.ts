import { describe, expect, it } from 'vitest';
import type { Aspect } from './index.ts';
import { editSize, fitArea, frameIn, nearestAspect, sizeFor } from './size.ts';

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

describe('EDIT-001 편집 크기', () => {
  it('edit_001_output_keeps_source_ratio_at_1mp_on_32_grid', () => {
    for (const [w, h] of [
      [4000, 3000],
      [1080, 1920],
      [600, 600],
      [3000, 1000],
    ] as const) {
      const s = editSize(w, h);
      expect(s.width % 32).toBe(0);
      expect(s.height % 32).toBe(0);
      expect(Math.abs(s.width * s.height - 1024 * 1024) / (1024 * 1024)).toBeLessThan(0.08);
      expect(Math.abs(s.width / s.height - w / h) / (w / h)).toBeLessThan(0.04);
    }
  });
  it('edit_001_reference_shrinks_to_1mp_but_never_grows', () => {
    expect(fitArea(4000, 3000)).toEqual({ width: 1182, height: 887 });
    expect(fitArea(640, 480)).toEqual({ width: 640, height: 480 });
  });
  it('edit_001_pose_frame_fits_and_centers_without_stretch', () => {
    expect(frameIn(500, 1000, 1024, 1024)).toEqual({ width: 512, height: 1024, left: 256, top: 0 });
  });
});

describe('EDIT-001 표시 비율', () => {
  it('edit_001_nearest_aspect_picks_closest_named_ratio', () => {
    expect(nearestAspect(1000, 1500)).toBe('2:3');
    expect(nearestAspect(1920, 1080)).toBe('16:9');
    expect(nearestAspect(500, 500)).toBe('1:1');
  });
});
