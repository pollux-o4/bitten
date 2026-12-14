import { describe, expect, it } from 'vitest';
import { cornersOf, idlePieces, windowOf } from './split-geometry';

describe('job_002 분할 무대 기하', () => {
  it('두 조각은 대기 사각형을 빈틈없이 덮고, y는 칸 높이 비율대로 나눈다', () => {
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

  it('창은 조각 자리를 층 가장자리에서 잘라 내고, 붙은 조각은 맞닿은 모서리만 각진다', () => {
    const piece = { left: 200, top: 0, width: 200, height: 300 };
    expect(windowOf(piece, 400, 412, cornersOf('x', 1, true), '26px')).toBe(
      'inset(0px 0px 112px 200px round 0px 26px 26px 0px)',
    );
    expect(cornersOf('y', 0, false)).toEqual([true, true, true, true]);
  });
});
