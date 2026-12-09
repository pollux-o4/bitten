/** UI-006: 뷰어 끌기를 놓았을 때의 뜻. 멀리 끌었거나 빠르게 튕겼으면(속도) 넘기고/닫는다. */
export type SwipeIntent = 'next' | 'prev' | 'close' | 'tap' | 'stay';

const DIST = { side: 70, down: 110 };
/** px/ms. 이보다 빠르면 거리와 무관하게 넘긴다(짧은 튕김도 통하게). */
const FLICK = 0.11;
const MIN_FLICK_PX = 16;

export function swipeIntent(x: number, y: number, ms: number): SwipeIntent {
  const t = Math.max(ms, 1);
  const flick = (d: number) => Math.abs(d) >= MIN_FLICK_PX && Math.abs(d) / t > FLICK;
  if (y > DIST.down || (y > 0 && flick(y) && y > Math.abs(x))) return 'close';
  if (x < -DIST.side || (x < 0 && flick(x))) return 'next';
  if (x > DIST.side || (x > 0 && flick(x))) return 'prev';
  if (Math.abs(x) < 6 && y < 6 && ms < 250) return 'tap';
  return 'stay';
}
