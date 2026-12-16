import type { InjectionKey, Ref } from 'vue';

/** --pgrp-row-gap과 공유하는 줄 간격(px). */
export const ROW_GAP = 10;

// 화면 위아래 1화면씩 여유분(O(화면))
const OVERSCAN = 1;

export type Range = readonly [number, number];
export const EMPTY: Range = [0, 0];
const isEmpty = (r: Range) => r[1] <= r[0];

export function rowWindow(top: number, rows: number, pitch: number, h: number, overscan = OVERSCAN): Range {
  if (rows <= 0 || pitch <= 0) return EMPTY;
  const lo = -h * overscan - top;
  const hi = h * (1 + overscan) - top;
  const from = Math.max(0, Math.floor(lo / pitch));
  const to = Math.min(rows, Math.ceil(hi / pitch));
  return to > from ? [from, to] : EMPTY;
}

export const sameRange = (a: Range, b: Range) => a[0] === b[0] && a[1] === b[1];

// 화면 내(core)는 즉시, 여유분은 budget만큼만 확장(O(1))
export function stepRange(cur: Range, target: Range, core: Range, budget: number): { next: Range; used: number } {
  if (isEmpty(target)) return { next: EMPTY, used: 0 };
  let a = Math.max(cur[0], target[0]);
  let b = Math.min(cur[1], target[1]);
  const had = Math.max(0, b - a);
  if (b <= a) [a, b] = isEmpty(core) ? [target[0], target[0]] : [core[0], core[0]];
  if (!isEmpty(core)) {
    a = Math.min(a, core[0]);
    b = Math.max(b, core[1]);
  }
  let left = Math.max(0, budget);
  const down = Math.min(left, target[1] - b);
  b += down;
  left -= down;
  a -= Math.min(left, a - target[0]);
  return { next: [a, b], used: b - a - had };
}

export const rowSpan = (n: number, cols: number) => Math.max(1, Math.min(n, cols));

export const cellSize = (width: number, cols: number, gap: number) =>
  cols > 0 ? Math.max(0, (width - (cols - 1) * gap) / cols) : 0;

export type GroupHandle = {
  measure: (force?: boolean) => void;
  step: (budget: number) => number;
  settled: () => boolean;
};

export type PhotoFlowContext = {
  cols: Readonly<Ref<number>>;
  pitch: () => number;
  register: (g: GroupHandle) => () => void;
  schedule: () => void;
  relayout: () => void;
};
export const PHOTO_FLOW: InjectionKey<PhotoFlowContext> = Symbol('photo-flow');
