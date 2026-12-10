import { describe, expect, it } from 'vitest';
import { peekLayout } from './stack-peek';

const VW = 375;
const VH = 812;

describe('peekLayout', () => {
  it('gal_001_peek_inside_screen: 가장자리 칸이어도 모든 장이 화면 안에 든다', () => {
    for (const x of [0, 125, 250]) {
      const l = peekLayout({ x, y: 400, w: 124, h: 124 }, 4, VW, VH);
      for (const c of l.cards) {
        expect(c.x).toBeGreaterThanOrEqual(16);
        expect(c.x + l.size).toBeLessThanOrEqual(VW - 16);
      }
    }
  });

  it('gal_001_peek_flips_below: 위에 자리가 없으면 칸 아래로 편다', () => {
    expect(peekLayout({ x: 0, y: 40, w: 124, h: 124 }, 3, VW, VH).below).toBe(true);
    expect(peekLayout({ x: 0, y: 500, w: 124, h: 124 }, 3, VW, VH).below).toBe(false);
  });

  it('gal_001_peek_fan: 가운데를 기준으로 좌우 대칭으로 기운다', () => {
    const r = peekLayout({ x: 125, y: 500, w: 124, h: 124 }, 3, VW, VH).cards.map((c) => c.rot);
    expect(r).toEqual([-7, 0, 7]);
  });
});
