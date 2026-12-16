type Box = Pick<DOMRect, 'top' | 'bottom'>;
type View = { width: number; height: number };

const GAP = 8;
const EDGE = 16;
/** 버튼 옆이 좁아도 이만큼은 확보한다(버튼을 조금 덮더라도 화면 밖으로는 나가지 않는다). */
const ROOM = 420;

/** 기준 칸에 붙어 뜨는 층의 세로 자리(순수, O(1)): 아래가 원칙, 아래가 모자라고 위가 더 넓으면 위로.
 *  offset은 위로 열리면 화면 아래에서, 아니면 위에서 잰 거리. 늘 화면 안쪽 EDGE에 머문다. */
export function sideOf(anchor: Box, want: number, viewH: number, floor = 0) {
  const below = viewH - anchor.bottom - GAP - EDGE;
  const above = anchor.top - GAP - EDGE;
  const up = below < want && above > below;
  const max = Math.max(up ? above : below, floor);
  const h = Math.min(want, max);
  const offset = Math.max(EDGE, Math.min((up ? viewH - anchor.top : anchor.bottom) + GAP, viewH - EDGE - h));
  return { up, offset, max };
}

const vertical = (s: ReturnType<typeof sideOf>, x: 'right' | 'center') => ({
  '--top': s.up ? 'auto' : `${s.offset}px`,
  '--bottom': s.up ? `${s.offset}px` : 'auto',
  '--origin': `${s.up ? 'bottom' : 'top'} ${x}`,
});

/** 버튼에서 뜨는 시트: 버튼 오른쪽 끝에 맞춘다. */
export function popoverSpot(anchor: Box & Pick<DOMRect, 'right'>, size: View, view: View) {
  const s = sideOf(anchor, size.height, view.height, Math.min(ROOM, view.height - EDGE * 2));
  const right = Math.max(EDGE, Math.min(view.width - anchor.right, view.width - EDGE - size.width));
  return { ...vertical(s, 'right'), '--right': `${right}px`, '--max-h': `${s.max}px` };
}

/** 칸에서 뜨는 목록: 칸과 같은 폭, 높이는 want까지. */
export function dropSpot(anchor: Box & Pick<DOMRect, 'left' | 'width'>, want: number, view: View) {
  const s = sideOf(anchor, want, view.height);
  return {
    ...vertical(s, 'center'),
    '--left': `${anchor.left}px`,
    '--width': `${anchor.width}px`,
    '--max-h': `${Math.min(want, s.max)}px`,
  };
}
