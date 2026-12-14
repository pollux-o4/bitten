import { describe, expect, it } from 'vitest';
import { frameOf, idlePieces } from './split-geometry';

describe('job_002 분할 무대 기하', () => {
  it('두 조각은 대기 사각형을 빈틈없이 덮고, 그림 틀은 늘 무대 원점에 붙는다', () => {
    const tiles = [
      { left: 0, top: 0, width: 400, height: 300 },
      { left: 0, top: 312, width: 400, height: 100 },
    ] as const;
    for (const axis of ['x', 'y'] as const) {
      const [a, b] = idlePieces(axis, 400, 300, tiles);
      expect(a.width * a.height + b.width * b.height).toBeCloseTo(400 * 300);
      for (const p of [a, b]) {
        const f = frameOf(p, 400, 300);
        expect([p.left + f.left, p.top + f.top]).toEqual([0, 0]);
      }
    }
    // y는 칸 높이 비율(3:1)대로 나눈다.
    expect(idlePieces('y', 400, 300, tiles)[0].height).toBeCloseTo(225);
  });
});
