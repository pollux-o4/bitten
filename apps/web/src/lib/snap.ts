// WF-003 배치 편집의 스마트 가이드(Figma식): 옮기는 상자의 왼쪽·가운데·오른쪽(위·가운데·아래)을 다른 상자의 같은 선에 붙인다.
import type { Box } from './viewport';

export interface Guide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type Axis = 'x' | 'y';
const lines = (b: Box, a: Axis) => (a === 'x' ? [b.x, b.x + b.w / 2, b.x + b.w] : [b.y, b.y + b.h / 2, b.y + b.h]);

/** 한 축에서 tol 안의 가장 가까운 선: 옮길 거리와 맞춘 선·짝 상자. */
function nearest(b: Box, others: readonly Box[], a: Axis, tol: number) {
  let best: { d: number; at: number; other: Box } | undefined;
  for (const o of others) {
    for (const m of lines(b, a)) {
      for (const t of lines(o, a)) {
        const d = t - m;
        if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: t, other: o };
      }
    }
  }
  return best;
}

/**
 * 붙일 거리(dx, dy)와 그릴 가이드 선. 축마다 따로 고르며 O(n) 시간(상자당 3×3 비교) · O(1) 추가 공간.
 * 가이드는 맞춘 선 위에서 두 상자를 잇는 길이만큼 그린다.
 */
export function snapBox(b: Box, others: readonly Box[], tol: number): { dx: number; dy: number; guides: Guide[] } {
  const sx = nearest(b, others, 'x', tol);
  const sy = nearest(b, others, 'y', tol);
  const dx = sx?.d ?? 0;
  const dy = sy?.d ?? 0;
  const m = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h };
  const guides: Guide[] = [];
  if (sx) {
    const y1 = Math.min(m.y, sx.other.y);
    const y2 = Math.max(m.y + m.h, sx.other.y + sx.other.h);
    guides.push({ x1: sx.at, y1, x2: sx.at, y2 });
  }
  if (sy) {
    const x1 = Math.min(m.x, sy.other.x);
    const x2 = Math.max(m.x + m.w, sy.other.x + sy.other.w);
    guides.push({ x1, y1: sy.at, x2, y2: sy.at });
  }
  return { dx, dy, guides };
}
