import { animate } from 'motion-v';
import { invert } from './flip';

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
