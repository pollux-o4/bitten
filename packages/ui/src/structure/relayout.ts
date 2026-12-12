// UI-006: 격자 재배치 거래(Transaction). 칸 자리가 바뀌는 모든 변화(열 수·목록)는 이 하나를 거친다:
// 기억(First) → DOM 갱신 → 보던 칸 고정(스크롤 보정) → 창 다시 고르기 → 옛 자리에서 잇기(Last·Invert·Play).
import { nextTick } from 'vue';
import { cancelFlip, invert, motionTokens, playEnter, playMove } from '../motion/flip';

/** 칸 요소 표식: data-cell(칸 key) · data-i(묶음 안 순번). 칸 영역은 data-k(한 줄 칸 수). */
const CELL = '[data-cell]';

type Anchor = { key: string; box: Element | null; i: number; top: number };
type Snapshot = { rects: Map<string, DOMRect>; anchor: Anchor | null };

/** 보던 칸: 화면 위 가장자리 아래에서 처음 보이는 칸(읽는 순서). 맨 위에 있으면 고정하지 않는다(새 사진이 위에 보이게). */
function findAnchor(cells: readonly HTMLElement[], rects: Map<string, DOMRect>): Anchor | null {
  if (scrollY < 1) return null;
  for (const el of cells) {
    const r = rects.get(el.dataset.cell ?? '');
    if (r && r.top >= 0)
      return { key: el.dataset.cell ?? '', box: el.parentElement, i: Number(el.dataset.i), top: r.top };
  }
  return null;
}

function snapshot(root: HTMLElement): Snapshot {
  const cells = [...root.querySelectorAll<HTMLElement>(CELL)];
  // 도는 중인 FLIP까지 포함해 '지금 보이는 자리'를 읽는다: 도중에 다시 바뀌어도 그 자리에서 이어 간다.
  const rects = new Map(cells.map((el) => [el.dataset.cell ?? '', el.getBoundingClientRect()]));
  return { rects, anchor: findAnchor(cells, rects) };
}

/** 보던 칸의 새 화면 위치. 지금 그려져 있으면 그 자리, 창 밖이면 묶음 칸 영역 위치 + 줄 번호 × 줄 간격. */
function anchorTop(root: HTMLElement, a: Anchor, pitch: number): number | null {
  const el = root.querySelector<HTMLElement>(`[data-cell="${CSS.escape(a.key)}"]`);
  if (el) return el.getBoundingClientRect().top;
  if (!(a.box instanceof HTMLElement) || !a.box.isConnected) return null;
  const k = Number(a.box.dataset.k) || 1;
  return a.box.getBoundingClientRect().top + Math.floor(a.i / k) * pitch;
}

/** 읽기를 모두 끝낸 뒤 쓴다: 읽기·쓰기를 번갈면 칸마다 레이아웃을 다시 계산한다(O(n) → 1회). */
function play(cells: HTMLElement[], before: Snapshot, t: ReturnType<typeof motionTokens>) {
  const plan = cells.map((el) => {
    const from = before.rects.get(el.dataset.cell ?? '');
    return { el, v: from ? invert(from, el.getBoundingClientRect()) : undefined };
  });
  for (const { el, v } of plan) {
    if (v === undefined) playEnter(el, t);
    else if (v) playMove(el, v, t);
  }
}

/**
 * root 아래 칸들의 재배치를 잇는다. begin()은 바뀌기 직전(DOM이 옛 모습일 때) 부르고, 같은 틱 안의 여러 번은 한 번으로 묶인다.
 * measureAll: 창 렌더링을 다시 고르게 하는 콜백(보정한 스크롤 기준). pitch: 줄 간격(px).
 */
export function createRelayout(opts: {
  root: () => HTMLElement | undefined;
  measureAll: () => void;
  pitch: () => number;
  /** false면 기억·잇기 없이 창만 다시 고른다(첫 그림 전). */
  animate: () => boolean;
}) {
  let pending: Snapshot | null = null;

  async function finish() {
    const root = opts.root();
    const before = pending;
    pending = null;
    if (!root || !before) return;
    const cells = () => [...root.querySelectorAll<HTMLElement>(CELL)];
    for (const el of cells()) cancelFlip(el);
    restoreAnchor(root, before.anchor);
    opts.measureAll();
    await nextTick();
    const t = motionTokens(root);
    if (t.move) play(cells(), before, t);
  }

  /** 보던 칸이 같은 화면 자리에 남도록 스크롤을 보정한다. */
  function restoreAnchor(root: HTMLElement, a: Snapshot['anchor']) {
    if (!a) return;
    const top = anchorTop(root, a, opts.pitch());
    if (top !== null && Math.abs(top - a.top) > 0.5) scrollBy({ top: top - a.top, behavior: 'instant' });
  }

  return {
    begin() {
      const root = opts.root();
      if (pending || !root) return;
      if (!opts.animate()) {
        void nextTick(opts.measureAll);
        return;
      }
      pending = snapshot(root);
      void nextTick(finish);
    },
  };
}
