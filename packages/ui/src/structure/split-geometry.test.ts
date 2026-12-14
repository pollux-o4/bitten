import { describe, expect, it } from 'vitest';
import { cornersOf, idlePieces, windowOf } from './split-geometry';

describe('job_002 분할 무대 기하', () => {
  it('ui_006_split: 두 조각은 대기 사각형을 빈틈없이 덮고, y는 칸 높이 비율대로 나눈다', () => {
    const tiles = [
      { left: 0, top: 0, width: 400, height: 300 },
      { left: 0, top: 312, width: 400, height: 100 },
    ] as const;
    for (const axis of ['x', 'y'] as const) {
      const [a, b] = idlePieces(axis, 400, 300, tiles);
      expect(a.width * a.height + b.width * b.height).toBeCloseTo(400 * 300);
    }
    expect(idlePieces('y', 400, 300, tiles)[0].height).toBeCloseTo(225);
  });

  it('ui_006_split_seam: 붙은 두 창은 폭이 소수여도 같은 경계를 공유하고, 맞닿은 모서리만 각진다', () => {
    const w = 415.5;
    const [a, b] = idlePieces('x', w, 311.625);
    const edge = (s: string) => s.match(/[\d.]+px/g)?.map(parseFloat) ?? [];
    const [, right] = edge(windowOf(a, w, 400, cornersOf('x', 0, true), '26px'));
    const [, , , left] = edge(windowOf(b, w, 400, cornersOf('x', 1, true), '26px'));
    expect(w - (right ?? 0)).toBe(left);
    expect(windowOf(b, w, 400, cornersOf('x', 1, true), '26px')).toMatch(/round 0px 26px 26px 0px\)$/);
    expect(cornersOf('y', 0, false)).toEqual([true, true, true, true]);
  });
});
