import { animate } from 'motion-v';
import { invert, transformOf } from './flip';

const nodes = new Map<string, HTMLElement>();

export const shared = {
  set(id: string, el: HTMLElement) {
    nodes.set(id, el);
  },
  /** 목록 재배치 중 다른 요소가 이어받았으면 지우지 않음. */
  delete(id: string, el: HTMLElement) {
    if (nodes.get(id) === el) nodes.delete(id);
  },
  rect: (id: string) => nodes.get(id)?.getBoundingClientRect(),
  leave(id: string, el: HTMLElement) {
    if (nodes.get(id) !== el) return;
    left.set(id, { rect: el.getBoundingClientRect(), at: performance.now() });
    nodes.delete(id);
  },
};

/** 오래된 자리에서 날아오는 엉뚱한 연결 방지용 짧은 창. */
const left = new Map<string, { rect: DOMRect; at: number }>();
const LEAVE_WINDOW_MS = 1500;

export async function morphFrom(id: string, el: HTMLElement) {
  const hit = left.get(id);
  left.delete(id);
  // 다시 그리기 중 잠깐 빠졌다 돌아온 경우는 이어받기 아님
  if (nodes.has(id) || !hit || performance.now() - hit.at > LEAVE_WINDOW_MS) return;
  const v = invert(hit.rect, el.getBoundingClientRect(), 'width');
  if (!v) return;
  await animate(
    el,
    { x: [v.x, 0], y: [v.y, 0], scale: [v.s, 1], opacity: [0.4, 1] },
    { type: 'spring', bounce: 0.12, visualDuration: 0.45 },
  );
}

async function flipFrom(el: HTMLElement, from: DOMRect | undefined) {
  const v = from ? invert(from, el.getBoundingClientRect(), 'cover') : null;
  if (!v) return;
  el.dataset.flying = '';
  await animate(
    el,
    { x: [v.x, 0], y: [v.y, 0], scale: [v.s, 1], borderRadius: ['14px', '0px'] },
    { type: 'spring', bounce: 0.16, visualDuration: 0.42 },
  );
  delete el.dataset.flying;
}

export function useSharedEnter(id: string) {
  const from = shared.rect(id);
  let done = false;
  return (el: HTMLElement) => {
    if (done) return;
    done = true;
    void flipFrom(el, from);
  };
}

/**
 * 닫을 때 큰 사진을 원래 칸 자리로 되돌려 보낸다(열 때 morph의 거꾸로). 손짓으로 옮겨진 모습에서 그대로 이어 간다.
 * 칸이 화면에 없으면(가상화로 빠짐) false — 부른 쪽은 그냥 사라지게 둔다. 움직임 줄이기면 하지 않는다.
 */
export async function flyBack(id: string, el: HTMLElement): Promise<boolean> {
  const to = shared.rect(id);
  if (
    !to ||
    !to.width ||
    to.bottom < 0 ||
    to.top > innerHeight ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return false;
  const seen = el.getBoundingClientRect();
  const was = el.style.transform;
  el.style.transform = 'none';
  const base = el.getBoundingClientRect();
  el.style.transform = was;
  const end = invert(to, base, 'cover');
  if (!end) return false;
  const start = invert(seen, base, 'width');
  el.dataset.flying = '';
  await el
    .animate(
      [{ transform: start ? transformOf(start) : 'none' }, { transform: transformOf(end), borderRadius: '14px' }],
      { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
    )
    .finished.catch(() => undefined);
  return true;
}
