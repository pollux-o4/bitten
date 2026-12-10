export type Box = { x: number; y: number; w: number; h: number };
type PeekCard = { x: number; y: number; rot: number; fx: number; fy: number; k: number };
export type PeekLayout = {
  size: number;
  actionW: number;
  cards: PeekCard[];
  below: boolean;
  actionY: number;
  actionX: number;
};

const MARGIN = 16;
const OVERLAP = 0.78;
const ACTION_H = 92;
const MAX = 300;
const ACTION_MIN_W = 220;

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
  let bottom = rowY + size;
  const cards = Array.from({ length: n }, (_, i) => {
    const d = i - mid;
    const x = left + i * step;
    const y = rowY + d * d * 5;
    const rot = d * 7;
    const t = (Math.abs(rot) * Math.PI) / 180;
    bottom = Math.max(bottom, y + (size / 2) * (1 + Math.cos(t) + Math.sin(t)));
    return { x, y, rot, fx: cx - (x + size / 2), fy: cy - (y + size / 2), k: Math.min(anchor.w / size, 1) };
  });
  const actionW = Math.min(Math.max(total, ACTION_MIN_W), vw - MARGIN * 2);
  const actionX = Math.min(Math.max(left + total / 2, MARGIN + actionW / 2), vw - MARGIN - actionW / 2);
  return {
    size,
    actionW,
    cards,
    below,
    actionY: bottom + 14,
    actionX,
  };
}
