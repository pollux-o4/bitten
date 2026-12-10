import { describe, expect, it } from 'vitest';
import { peekLayout } from './stack-peek';

const SCREENS = [
  [320, 568],
  [390, 844],
  [1280, 800],
  [1920, 1080],
] as const;
const extent = (size: number, s: number, rot: number) => {
  const t = (Math.abs(rot) * Math.PI) / 180;
  return ((size * s) / 2) * (Math.cos(t) + Math.sin(t));
};

describe('peekLayout scatter', () => {
  it('gal_001_peek_inside_screen', () => {
    for (const [vw, vh] of SCREENS)
      for (const n of [2, 3, 4, 5, 6])
        for (const ax of [0, vw / 2 - 62, vw - 124])
          for (const ay of [16, vh / 2, vh - 140]) {
            const l = peekLayout({ x: ax, y: ay, w: 124, h: 124 }, n, vw, vh, `k${n}${ax}${ay}`);
            for (const c of l.cards) {
              const e = extent(l.size, c.s, c.rot);
              const mx = c.x + l.size / 2;
              const my = c.y + l.size / 2;
              expect(mx - e).toBeGreaterThanOrEqual(15.5);
              expect(mx + e).toBeLessThanOrEqual(vw - 15.5);
              expect(my - e).toBeGreaterThanOrEqual(15.5);
            }
            expect(l.actionX - l.actionW / 2).toBeGreaterThanOrEqual(15.99);
            expect(l.actionX + l.actionW / 2).toBeLessThanOrEqual(vw - 15.99);
          }
  });

  it('gal_001_peek_overlap_bounded', () => {
    for (const n of [2, 4, 6])
      for (const seed of ['a', 'b', 'woman#0', 'cat#3']) {
        const { cards, size } = peekLayout({ x: 140, y: 500, w: 124, h: 124 }, n, 390, 844, seed);
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++) {
            const a = cards[i] as (typeof cards)[number];
            const b = cards[j] as (typeof cards)[number];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            expect(d).toBeGreaterThanOrEqual(((a.s + b.s) / 2) * size * 0.7 - 1);
          }
      }
  });

  it('gal_001_peek_front_on_top_and_largest', () => {
    const { cards } = peekLayout({ x: 140, y: 500, w: 124, h: 124 }, 5, 390, 844, 'x');
    const [front, ...rest] = cards;
    for (const c of rest) {
      expect(front?.z).toBeGreaterThan(c.z);
      expect(front?.s).toBeGreaterThan(c.s);
    }
  });

  it('gal_001_peek_deterministic_per_seed', () => {
    const at = { x: 140, y: 500, w: 124, h: 124 };
    expect(peekLayout(at, 4, 390, 844, 's')).toEqual(peekLayout(at, 4, 390, 844, 's'));
    expect(peekLayout(at, 4, 390, 844, 's').cards).not.toEqual(peekLayout(at, 4, 390, 844, 't').cards);
  });

  it('gal_001_peek_action_clear_of_cards', () => {
    for (const n of [2, 4, 6]) {
      const l = peekLayout({ x: 140, y: 600, w: 124, h: 124 }, n, 390, 844, 'q');
      const lowest = Math.max(...l.cards.map((c) => c.y + l.size / 2 + extent(l.size, c.s, c.rot)));
      expect(l.actionY).toBeGreaterThanOrEqual(lowest);
    }
  });

  it('gal_001_peek_flips_below', () => {
    expect(peekLayout({ x: 0, y: 40, w: 124, h: 124 }, 3, 390, 844, 'f').below).toBe(true);
    expect(peekLayout({ x: 0, y: 600, w: 124, h: 124 }, 3, 390, 844, 'f').below).toBe(false);
  });
});
