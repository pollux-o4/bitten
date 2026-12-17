import { nextTick } from 'vue';
import { cancelFlip, invert, motionTokens, playEnter, playMove } from '../motion/flip';

const CELL = '[data-cell]';

type Anchor = { key: string; box: Element | null; i: number; top: number };
type Snapshot = { rects: Map<string, DOMRect>; anchor: Anchor | null };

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
  // 진행 중인 FLIP을 포함해 현재 보이는 자리 기준으로 이어감
  const rects = new Map(cells.map((el) => [el.dataset.cell ?? '', el.getBoundingClientRect()]));
  return { rects, anchor: findAnchor(cells, rects) };
}

type Offset = (box: HTMLElement, i: number) => number | null;
function anchorTop(root: HTMLElement, a: Anchor, offset: Offset): number | null {
  const el = root.querySelector<HTMLElement>(`[data-cell="${CSS.escape(a.key)}"]`);
  if (el) return el.getBoundingClientRect().top;
  if (!(a.box instanceof HTMLElement) || !a.box.isConnected) return null;
  const y = offset(a.box, a.i);
  return y === null ? null : a.box.getBoundingClientRect().top + y;
}

/** 읽기·쓰기 분리로 칸마다 레이아웃 재계산 방지(O(n) → 1회). */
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

export function createRelayout(opts: {
  root: () => HTMLElement | undefined;
  measureAll: () => void;
  /** 그려지지 않은 칸의 줄 위치(px, 칸 영역 기준) */
  offset: Offset;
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

  function restoreAnchor(root: HTMLElement, a: Snapshot['anchor']) {
    if (!a) return;
    const top = anchorTop(root, a, opts.offset);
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
