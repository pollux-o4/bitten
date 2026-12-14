/** 떠 있는 버블의 자리: 좌우 가장자리 하나 + 화면 아래에서 띄운 높이(px). BFloatDock이 쓰는 순수 규칙. */
export type Spot = { side: 'left' | 'right'; bottom: number };

/** 이보다 덜 움직이면 끌기가 아니라 누름. */
const DRAG_SLOP = 6;

export const isDrag = (dx: number, dy: number) => Math.hypot(dx, dy) >= DRAG_SLOP;

/** 놓은 자리 → 가까운 가장자리, 높이는 floor(탭 바 위) ~ ceiling(화면 위 여백) 사이로. */
export function snapSpot(
  drop: { left: number; width: number; bottom: number },
  view: { width: number; height: number },
  floor: number,
  ceiling: number,
): Spot {
  const side = drop.left + drop.width / 2 < view.width / 2 ? 'left' : 'right';
  return { side, bottom: clamp(view.height - drop.bottom, floor, ceiling) };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** 저장값은 기기에 남은 남의 글일 수 있다: 모양이 맞을 때만 쓴다. */
export function parseSpot(raw: string | null): Spot | null {
  try {
    const v = JSON.parse(raw ?? 'null');
    return v && (v.side === 'left' || v.side === 'right') && Number.isFinite(v.bottom)
      ? { side: v.side, bottom: v.bottom }
      : null;
  } catch {
    return null;
  }
}
