export function needsTip(el: Pick<HTMLElement, 'dataset' | 'textContent' | 'scrollWidth' | 'clientWidth'>): boolean {
  const tip = el.dataset.tip?.trim();
  return !!tip && (el.textContent?.trim() !== tip || el.scrollWidth > el.clientWidth);
}

export type TipSide = 'below' | 'end';
type Rect = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };
export interface TipPlace {
  left: number;
  top: number;
  origin: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(lo, v), hi);

/**
 * 풍선 자리(전략 표): 정해진 쪽에 두고, 화면을 넘으면 반대쪽으로 뒤집은 뒤 다른 축은 화면 안으로 민다. O(1).
 * 레일처럼 세로로 늘어선 아이콘은 end로 옆에 띄워야 다음 아이콘을 가리지 않는다.
 */
export function placeTip(a: Rect, tip: Size, view: Size, side: TipSide, gap: number): TipPlace {
  if (side === 'end') {
    const fits = a.left + a.width + gap + tip.width <= view.width - gap;
    const left = fits ? a.left + a.width + gap : a.left - gap - tip.width;
    const top = clamp(a.top + a.height / 2 - tip.height / 2, gap, view.height - tip.height - gap);
    return { left, top, origin: `${fits ? '0' : '100%'} ${a.top + a.height / 2 - top}px` };
  }
  const left = clamp(a.left + a.width / 2 - tip.width / 2, gap, view.width - tip.width - gap);
  const below = a.top + a.height + gap;
  const up = below + tip.height > view.height - gap;
  return {
    left,
    top: up ? a.top - gap - tip.height : below,
    origin: `${a.left + a.width / 2 - left}px ${up ? '100%' : '0'}`,
  };
}
