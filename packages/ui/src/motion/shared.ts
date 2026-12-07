import { animate } from 'motion-v';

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
};

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** el을 from 자리에서 지금 자리로 스프링으로 옮긴다. 움직이는 동안 data-flying이 붙어 CSS 전환과 겹치지 않게 한다. */
async function flipFrom(el: HTMLElement, from: DOMRect | undefined) {
  const to = el.getBoundingClientRect();
  if (!from || !to.width || reduced()) return;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = Math.max(from.width / to.width, from.height / to.height);
  el.dataset.flying = '';
  await animate(
    el,
    { x: [dx, 0], y: [dy, 0], scale: [s, 1], borderRadius: ['14px', '0px'] },
    { type: 'spring', bounce: 0.16, visualDuration: 0.42 },
  );
  delete el.dataset.flying;
}

/**
 * 대상 쪽 진입점. 열리는 순간 출발 자리를 기억해 두고, 돌려준 함수를 이미지 load에 걸면 첫 한 번만 날아온다.
 * 넘기기처럼 같은 화면 안에서 이미지가 바뀌는 경우는 다시 날지 않는다.
 */
export function useSharedEnter(id: string) {
  const from = shared.rect(id);
  let done = false;
  return (e: Event) => {
    if (done) return;
    done = true;
    void flipFrom(e.currentTarget as HTMLElement, from);
  };
}
