export type Box = { x: number; y: number; w: number; h: number };
type PeekCard = { x: number; y: number; rot: number; fx: number; fy: number; k: number };
export type PeekLayout = {
  size: number;
  width: number;
  cards: PeekCard[];
  below: boolean;
  actionY: number;
  actionX: number;
};

const MARGIN = 16;
const OVERLAP = 0.78;
const ACTION_H = 92;
const MAX = 300;

/** 눌린 칸(anchor) 둘레에 n장을 부채꼴로 놓는다. 화면 안에 들고, 위에 자리가 없으면 아래로 편다. O(n). */
export function peekLayout(anchor: Box, n: number, vw: number, vh: number, top = MARGIN): PeekLayout {
  const fit = (vw - MARGIN * 2) / (1 + (n - 1) * OVERLAP);
  const size = Math.floor(Math.min(Math.max(anchor.w * 1.25, 136), vh * 0.34, MAX, fit));
  const step = size * OVERLAP;
  const total = size + (n - 1) * step;
  const cx = anchor.x + anchor.w / 2;
  const cy = anchor.y + anchor.h / 2;
  const left = Math.min(Math.max(cx - total / 2, MARGIN), vw - MARGIN - total);
  const aboveY = anchor.y - size - ACTION_H - 12;
  const below = aboveY < top && anchor.y + anchor.h + size + ACTION_H + 12 <= vh - MARGIN;
  const rowY = below ? anchor.y + anchor.h + 12 : Math.max(aboveY, top);
  const mid = (n - 1) / 2;
  const cards = Array.from({ length: n }, (_, i) => {
    const d = i - mid;
    const x = left + i * step;
    const y = rowY + d * d * 5;
    return { x, y, rot: d * 7, fx: cx - (x + size / 2), fy: cy - (y + size / 2), k: Math.min(anchor.w / size, 1) };
  });
  return {
    size,
    width: total,
    cards,
    below,
    actionY: rowY + size + 14,
    actionX: left + total / 2,
  };
}
