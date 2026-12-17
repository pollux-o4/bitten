import { invert, transformOf } from '../motion/flip';

// SHARE-015 열기·닫기: 누른 동그라미(origin)에서 커지고 그리로 줄어든다. 움직임 줄이기면 페이드만.
type Box = { left: number; top: number; width: number; height: number };

export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export function cssMs(name: string, fallback: number): number {
  const v = css(name);
  if (!v) return fallback;
  return v.endsWith('ms') ? Number.parseFloat(v) : Number.parseFloat(v) * 1000;
}
function fromOrigin(card: HTMLElement, origin: Box | undefined): string | null {
  if (!origin || reducedMotion()) return null;
  const v = invert(origin, card.getBoundingClientRect(), 'width');
  return v ? transformOf(v) : null;
}

export function storyEnter(card: HTMLElement, backdrop: HTMLElement | null, origin: Box | undefined) {
  const from = fromOrigin(card, origin);
  const easing = css('--ease-out') || 'ease-out';
  const fade = cssMs('--dur-fade', 200);
  card.animate(
    from
      ? [
          { transform: from, opacity: 0, borderRadius: '50%' },
          { transform: 'none', opacity: 1 },
        ]
      : [{ opacity: 0 }, { opacity: 1 }],
    { duration: from ? cssMs('--dur-enter', 300) : fade, easing },
  );
  backdrop?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing });
}

/** 지금 자리(쓸다 놓은 인라인 transform)에서 출발해 끝나면 풀린다. */
export async function storyLeave(card: HTMLElement | null, backdrop: HTMLElement | null, origin: Box | undefined) {
  const to = card ? fromOrigin(card, origin) : null;
  const easing = css('--ease-out') || 'ease-out';
  const duration = to ? cssMs('--dur-base', 280) : cssMs('--dur-fade', 200);
  const a = card?.animate(to ? [{ transform: to, opacity: 0, borderRadius: '50%' }] : [{ opacity: 0 }], {
    duration,
    easing,
    fill: 'forwards',
  });
  backdrop?.animate([{ opacity: 0 }], { duration, easing, fill: 'forwards' });
  await a?.finished.catch(() => {});
}

export function trapTab(root: HTMLElement | null, e: KeyboardEvent) {
  const list = [...(root?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? [])];
  const first = list[0];
  const last = list[list.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
