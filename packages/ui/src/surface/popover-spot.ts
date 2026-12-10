type Spot = {
  '--top': string;
  '--bottom': string;
  '--right': string;
  '--max-h': string;
  '--origin': string;
};
const GAP = 8;
const EDGE = 16;
/** 버튼 옆이 좁아도 이만큼은 확보한다(버튼을 조금 덮더라도 화면 밖으로는 나가지 않는다). */
const ROOM = 420;

/** 팝오버 자리(순수): 버튼 아래가 원칙, 아래가 모자라고 위가 더 넓으면 위로. 늘 화면 안쪽 16px에 머문다. */
export function popoverSpot(
  anchor: Pick<DOMRect, 'top' | 'bottom' | 'right'>,
  size: { width: number; height: number },
  view: { width: number; height: number },
): Spot {
  const below = view.height - anchor.bottom - GAP - EDGE;
  const above = anchor.top - GAP - EDGE;
  const up = below < size.height && above > below;
  const max = Math.max(up ? above : below, Math.min(ROOM, view.height - EDGE * 2));
  const h = Math.min(size.height, max);
  const start = Math.max(EDGE, Math.min((up ? view.height - anchor.top : anchor.bottom) + GAP, view.height - EDGE - h));
  const right = Math.max(EDGE, Math.min(view.width - anchor.right, view.width - EDGE - size.width));
  return {
    '--top': up ? 'auto' : `${start}px`,
    '--bottom': up ? `${start}px` : 'auto',
    '--right': `${right}px`,
    '--max-h': `${max}px`,
    '--origin': up ? 'bottom right' : 'top right',
  };
}
