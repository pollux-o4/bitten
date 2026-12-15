// 떠 있는 면 하나가 두 모습(예: 편집 단추 ↔ 편집 막대) 사이를 오갈 때, 같은 면이 커지고 줄어드는 것으로 보이게 한다.
// 크기는 clip-path로만 바꾼다(배치를 건드리지 않아 주변이 밀리지 않음). 곡선·길이는 디자인 토큰이 원본(SSoT).
import { onScopeDispose, type Ref, watch } from 'vue';

interface Rect {
  width: number;
  height: number;
}

/** 큰 면(big)을 왼쪽 위 기준으로 작은 면(small) 크기만 남기는 clip-path. 둥근 끝은 작은 면 높이의 반(알약). O(1). */
export function clipToSmall(small: Rect, big: Rect): string {
  const dx = Math.max(0, big.width - small.width);
  const dy = Math.max(0, big.height - small.height);
  return `inset(0 ${dx}px ${dy}px 0 round ${small.height / 2}px)`;
}

/** 토큰을 읽어 WAAPI에 넘긴다(WAAPI는 CSS 변수를 직접 못 읽는다). */
function motionTokens(el: Element) {
  const css = getComputedStyle(el);
  const ms = (name: string) => Number.parseFloat(css.getPropertyValue(name)) || 0;
  return {
    spring: css.getPropertyValue('--spring').trim() || 'ease-out',
    easeOut: css.getPropertyValue('--ease-out').trim() || 'ease-out',
    open: ms('--dur-base'),
    close: ms('--dur-fade'),
    stagger: ms('--stagger'),
  };
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 열림: 면이 작은 모습에서 펼쳐지고, 안의 항목은 받침을 뒤따라 떠오른다. */
function expand(el: HTMLElement, from: DOMRect, to: DOMRect) {
  const m = motionTokens(el);
  const full = `inset(0 0 0 0 round ${getComputedStyle(el).borderRadius})`;
  el.animate([{ clipPath: clipToSmall(from, to) }, { clipPath: full }], { duration: m.open, easing: m.spring });
  for (const [i, c] of [...el.children].entries())
    c.animate(
      [
        { opacity: 0, filter: 'blur(2px)', transform: 'translateX(-6px)' },
        { opacity: 1, filter: 'none', transform: 'none' },
      ],
      { duration: m.open - 40, delay: i * m.stagger, easing: m.easeOut, fill: 'backwards' },
    );
}

/** 닫힘: 사라질 모습의 사본이 새 모습 크기로 접히며(내용은 먼저 흐려짐) 새 모습에 겹쳐 사라진다. 여는 것보다 빠르다. */
function collapse(el: HTMLElement, ghost: HTMLElement, from: DOMRect, to: DOMRect) {
  const m = motionTokens(el);
  const box = el.offsetParent?.getBoundingClientRect() ?? new DOMRect();
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.dataset.morphGhost = '';
  Object.assign(ghost.style, {
    position: 'absolute',
    left: `${from.left - box.left}px`,
    top: `${from.top - box.top}px`,
    width: `${from.width}px`,
    margin: '0',
  });
  el.after(ghost);
  const full = `inset(0 0 0 0 round ${getComputedStyle(ghost).borderRadius})`;
  const shut = ghost.animate([{ clipPath: full }, { clipPath: clipToSmall(to, from) }], {
    duration: m.close,
    easing: m.spring,
    fill: 'forwards',
  });
  for (const c of ghost.children)
    c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: m.close / 2, easing: m.easeOut, fill: 'forwards' });
  el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: m.close, easing: m.easeOut });
  const drop = () => ghost.remove();
  shut.finished.then(drop, drop);
}

/**
 * el의 모습이 key(열림 여부)에 따라 바뀔 때 커지고 줄어드는 전환을 붙인다.
 * 바뀌기 직전(pre)에 지금 크기와 사본을 잡고, 바뀐 뒤(post)에 새 크기로 전환한다. 연달아 바뀌면 이전 전환을 끊고 새로 시작한다.
 */
export function useSurfaceMorph(el: Ref<HTMLElement | undefined>, open: () => boolean) {
  let from: DOMRect | undefined;
  let ghost: HTMLElement | undefined;
  const clear = () => {
    const e = el.value;
    if (!e) return;
    for (const a of e.getAnimations({ subtree: true })) a.cancel();
    for (const g of e.parentElement?.querySelectorAll(':scope > [data-morph-ghost]') ?? []) g.remove();
  };
  watch(
    open,
    (on) => {
      clear();
      from = el.value?.getBoundingClientRect();
      ghost = !on && el.value ? (el.value.cloneNode(true) as HTMLElement) : undefined;
    },
    { flush: 'pre' },
  );
  watch(
    open,
    (on) => {
      const e = el.value;
      if (!e || !from) return;
      const to = e.getBoundingClientRect();
      if (reduced()) e.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: motionTokens(e).close });
      else if (on) expand(e, from, to);
      else if (ghost) collapse(e, ghost, from, to);
    },
    { flush: 'post' },
  );
  onScopeDispose(clear);
}
