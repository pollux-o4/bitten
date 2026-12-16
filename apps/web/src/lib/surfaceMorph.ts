// 크기는 clip-path로만 바꾼다(배치를 건드리지 않아 주변이 밀리지 않음). 곡선·길이는 디자인 토큰이 원본(SSoT).
import { onScopeDispose, type Ref, watch } from 'vue';

interface Rect {
  width: number;
  height: number;
}

export function clipToSmall(small: Rect, big: Rect): string {
  const dx = Math.max(0, big.width - small.width);
  const dy = Math.max(0, big.height - small.height);
  return `inset(0 ${dx}px ${dy}px 0 round ${small.height / 2}px)`;
}

// WAAPI는 CSS 변수를 직접 못 읽는다.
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
