// UI-006: FLIP(First·Last·Invert·Play) 기하와 재생 — 자리를 옮긴 요소를 옛 자리에서 새 자리로 잇는 하나의 기준.
// 공유 요소 전환(썸네일 → 뷰어)과 격자 재배치(밀도·목록 변화)가 같은 계산을 쓴다. transform·opacity만 움직인다(합성 전용).

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
/** 새 자리(to)에 놓인 요소를 옛 자리(from)처럼 보이게 하는 역변환. 원점은 가운데. */
export type Invert = { x: number; y: number; s: number };

/**
 * from → to 역변환. fit='cover'면 옛 상자를 덮는 쪽 배율(비율이 다른 썸네일 → 원본), 'width'면 폭 배율(정사각 칸끼리).
 * 크기 0이면 null(그릴 수 없는 자리). 사실상 제자리면 null(애니메이션을 만들지 않는다).
 */
export function invert(from: Box, to: Box, fit: 'cover' | 'width' = 'width'): Invert | null {
  if (!from.width || !to.width || !to.height) return null;
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = fit === 'cover' ? Math.max(from.width / to.width, from.height / to.height) : from.width / to.width;
  return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(s - 1) < 0.005 ? null : { x, y, s };
}

export const transformOf = (v: Invert) => `translate(${v.x}px, ${v.y}px) scale(${v.s})`;

/** 움직임 토큰 한 벌. 한 번의 getComputedStyle로 읽는다(재배치 한 번에 스타일 계산 한 번). */
export type MotionTokens = { move: number; fade: number; moveEase: string; fadeEase: string };
export function motionTokens(el: Element = document.documentElement): MotionTokens {
  const cs = getComputedStyle(el);
  const ms = (n: string) => Number.parseFloat(cs.getPropertyValue(n)) || 0;
  const ease = (n: string) => cs.getPropertyValue(n).trim() || 'ease';
  // 동작 줄이기에서는 길이 토큰이 0이라 곧바로 끝난다.
  return {
    move: ms('--dur-base'),
    fade: ms('--dur-fade'),
    moveEase: ease('--ease-in-out'),
    fadeEase: ease('--ease-out'),
  };
}

/**
 * 이 모듈이 건 애니메이션(요소당 하나). getAnimations()는 부를 때마다 스타일을 다시 계산하므로
 * 칸 n개를 끊을 때 O(n)번 계산이 된다 — 직접 기억해 두고 끊는다(O(1)).
 */
const running = new WeakMap<Element, Animation>();
const track = (el: Element, a: Animation) => {
  running.set(el, a);
  a.onfinish = () => running.get(el) === a && running.delete(el);
};

/** el에 걸린 FLIP을 멈춘다(끊기). 지금 보이는 자리는 먼저 읽어 두어야 한다. */
export function cancelFlip(el: Element) {
  running.get(el)?.cancel();
  running.delete(el);
}

/** 역변환에서 제자리로(Play). */
export function playMove(el: HTMLElement, v: Invert, t: MotionTokens) {
  if (t.move)
    track(
      el,
      el.animate([{ transform: transformOf(v) }, { transform: 'none' }], { duration: t.move, easing: t.moveEase }),
    );
}

/** 새로 나타난 자리: 살짝 작은 데서 페이드로. */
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

/**
 * 지금 DOM이 한 번 그려진 뒤(다음 다음 프레임) fn을 부른다. 처음 모습에서 다음 모습으로 CSS 전환을 걸 때 쓴다:
 * 한 프레임만 기다리면 처음 모습과 같은 스타일 계산에 묶여 전환 없이 툭 바뀔 수 있다.
 */
export function afterPaint(fn: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
