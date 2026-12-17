// UI-006: FLIP 기하·재생(transform·opacity 합성 전용)

export type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
export type Invert = { x: number; y: number; s: number };

export function invert(from: Box, to: Box, fit: 'cover' | 'width' = 'width'): Invert | null {
  if (!from.width || !to.width || !to.height) return null;
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = fit === 'cover' ? Math.max(from.width / to.width, from.height / to.height) : from.width / to.width;
  return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(s - 1) < 0.005 ? null : { x, y, s };
}

export const transformOf = (v: Invert) => `translate(${v.x}px, ${v.y}px) scale(${v.s})`;

export type MotionTokens = { move: number; fade: number; moveEase: string; fadeEase: string };
export function motionTokens(el: Element = document.documentElement): MotionTokens {
  const cs = getComputedStyle(el);
  const ms = (n: string) => Number.parseFloat(cs.getPropertyValue(n)) || 0;
  const ease = (n: string) => cs.getPropertyValue(n).trim() || 'ease';
  return {
    move: ms('--dur-base'),
    fade: ms('--dur-fade'),
    moveEase: ease('--ease-in-out'),
    fadeEase: ease('--ease-out'),
  };
}

// getAnimations()의 O(n) 스타일 재계산 회피용 직접 추적
const running = new WeakMap<Element, Animation>();
const track = (el: Element, a: Animation) => {
  running.set(el, a);
  a.onfinish = () => running.get(el) === a && running.delete(el);
};

export function cancelFlip(el: Element) {
  running.get(el)?.cancel();
  running.delete(el);
}

export function playMove(el: HTMLElement, v: Invert, t: MotionTokens) {
  if (t.move)
    track(
      el,
      el.animate([{ transform: transformOf(v) }, { transform: 'none' }], { duration: t.move, easing: t.moveEase }),
    );
}

export function playEnter(el: HTMLElement, t: MotionTokens) {
  if (t.fade)
    track(
      el,
      el.animate(
        [
          { opacity: 0, transform: 'scale(.92)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: t.fade,
          easing: t.fadeEase,
        },
      ),
    );
}

/** 두 프레임 뒤 실행: 첫 프레임과 같은 스타일 계산에 묶이는 것 방지. */
export function afterPaint(fn: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
