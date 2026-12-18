import { describe, expect, it } from 'vitest';
import { snapBox } from './snap';

describe('wf_003_snap', () => {
  it('wf_003_snapBox_snaps_to_nearest_edges_and_emits_guides', () => {
    const other = { x: 100, y: 200, w: 80, h: 40 };

    // Out of tolerance -> no snap, no guides
    expect(snapBox({ x: 0, y: 0, w: 50, h: 50 }, [other], 5)).toEqual({ dx: 0, dy: 0, guides: [] });

    // Within tolerance on both x (left edge 97 -> 100) and y (top edge 203 -> 200)
    const snapped = snapBox({ x: 97, y: 203, w: 50, h: 50 }, [other], 5);
    expect(snapped.dx).toBe(3);
    expect(snapped.dy).toBe(-3);
    expect(snapped.guides).toHaveLength(2);
    expect(snapped.guides[0]).toEqual({ x1: 100, y1: 200, x2: 100, y2: 250 });
    expect(snapped.guides[1]).toEqual({ x1: 100, y1: 200, x2: 180, y2: 200 });

    // Closer box wins over farther box within tolerance
    const closer = { x: 99, y: 500, w: 40, h: 40 };
    const picked = snapBox({ x: 97, y: 0, w: 50, h: 50 }, [other, closer], 5);
    expect(picked.dx).toBe(2);
    expect(picked.dy).toBe(0);
    expect(picked.guides).toHaveLength(1);
  });
});
