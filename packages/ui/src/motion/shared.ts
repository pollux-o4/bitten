import { animate } from 'motion-v';
import { invert } from './flip';

/**
 * 공유 요소 전환(Registry + FLIP). 원본 쪽(썸네일)은 id로 자기 요소를 등록하고, 대상 쪽(뷰어)은 id로 출발 자리를 묻는다.
 * DOM 검색 대신 Map 조회라 O(1)이고, 마크업 속성 이름 같은 숨은 약속이 없다.
 */
const nodes = new Map<string, HTMLElement>();

export const shared = {
  set(id: string, el: HTMLElement) {
    nodes.set(id, el);
  },
  /** 같은 id를 다른 요소가 이어받았으면 지우지 않는다(목록 재배치 중 순서 뒤바뀜 대비). */
  delete(id: string, el: HTMLElement) {
    if (nodes.get(id) === el) nodes.delete(id);
  },
  rect: (id: string) => nodes.get(id)?.getBoundingClientRect(),
  /** 사라지기 직전 자리를 남긴다(목록 줄이 지워지는 같은 틱에 다른 칸이 이어받을 때). */
  leave(id: string, el: HTMLElement) {
    if (nodes.get(id) !== el) return;
    left.set(id, { rect: el.getBoundingClientRect(), at: performance.now() });
    nodes.delete(id);
  },
};

/** 방금 사라진 자리(id → 자리·시각). 이어받기는 짧은 창 안에서만 — 오래된 자리에서 날아오면 엉뚱한 연결이 된다. */
const left = new Map<string, { rect: DOMRect; at: number }>();
const LEAVE_WINDOW_MS = 1500;

/**
 * 모프(공유 요소 이어받기): id 줄이 방금 사라졌으면 그 자리에서 el이 커지며 나온다(크기 다른 요소끼리, 폭 기준).
 * 동작 줄이기면 제자리. 한 번 쓰면 지운다.
 */
export async function morphFrom(id: string, el: HTMLElement) {
  const hit = left.get(id);
  left.delete(id);
  // 줄이 아직 있으면(다시 그리기 중 잠깐 빠졌다 돌아온 것) 이어받기가 아니다.
  if (nodes.has(id) || !hit || performance.now() - hit.at > LEAVE_WINDOW_MS || reduced()) return;
  const v = invert(hit.rect, el.getBoundingClientRect(), 'width');
  if (!v) return;
  await animate(
    el,
    { x: [v.x, 0], y: [v.y, 0], scale: [v.s, 1], opacity: [0.4, 1] },
    { type: 'spring', bounce: 0.12, visualDuration: 0.45 },
  );
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** el을 from 자리에서 지금 자리로 스프링으로 옮긴다. 움직이는 동안 data-flying이 붙어 CSS 전환과 겹치지 않게 한다. */
async function flipFrom(el: HTMLElement, from: DOMRect | undefined) {
  const v = from && !reduced() ? invert(from, el.getBoundingClientRect(), 'cover') : null;
  if (!v) return;
  el.dataset.flying = '';
  await animate(
    el,
    { x: [v.x, 0], y: [v.y, 0], scale: [v.s, 1], borderRadius: ['14px', '0px'] },
    { type: 'spring', bounce: 0.16, visualDuration: 0.42 },
  );
  delete el.dataset.flying;
}

/**
 * 대상 쪽 진입점. 열리는 순간 출발 자리를 기억해 두고, 돌려준 함수에 날 요소를 넘기면(보통 이미지가 처음 보일 때) 첫 한 번만 날아온다.
 * 넘기기처럼 같은 화면 안에서 이미지가 바뀌는 경우는 다시 날지 않는다.
 */
export function useSharedEnter(id: string) {
  const from = shared.rect(id);
  let done = false;
  return (el: HTMLElement) => {
    if (done) return;
    done = true;
    void flipFrom(el, from);
  };
}
