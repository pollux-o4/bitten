import type { InjectionKey, Ref } from 'vue';

// 화면 위아래 1화면씩 여유분(O(화면))
const OVERSCAN = 1;

export type Range = readonly [number, number];
export const EMPTY: Range = [0, 0];
const isEmpty = (r: Range) => r[1] <= r[0];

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

export const cellSize = (width: number, cols: number, gap: number) =>
  cols > 0 ? Math.max(0, (width - (cols - 1) * gap) / cols) : 0;

export type GroupHandle = {
  measure: (force?: boolean) => void;
  step: (budget: number) => number;
  settled: () => boolean;
  /** 칸 영역 요소와 칸 i의 줄 위치(px) — 그려지지 않은 칸도 자리를 안다(밀도 바꿀 때 보던 자리 지키기) */
  box: () => HTMLElement | undefined;
  offset: (i: number) => number | null;
};

export type PhotoFlowContext = {
  /** 흐름 폭(px)·칸 간격(px)·목표 줄 높이(px, 밀도가 정함) */
  width: Readonly<Ref<number>>;
  gap: Readonly<Ref<number>>;
  target: Readonly<Ref<number>>;
  register: (g: GroupHandle) => () => void;
  schedule: () => void;
  relayout: () => void;
};
export const PHOTO_FLOW: InjectionKey<PhotoFlowContext> = Symbol('photo-flow');

/** 극단 비율(파노라마·세로 띠)이 줄을 무너뜨리지 않도록 이 안으로 묶는다. 칸만 묶이고 사진은 칸 안에서 원본 비율. */
const RATIO_MIN = 0.4;
const RATIO_MAX = 3;
export const clampRatio = (r: number) =>
  r > 0 && Number.isFinite(r) ? Math.min(RATIO_MAX, Math.max(RATIO_MIN, r)) : 1;

export type Row = { readonly start: number; readonly end: number; readonly top: number; readonly h: number };
export type Justified = {
  readonly rows: readonly Row[];
  /** 칸 i의 왼쪽 위치·폭 */
  readonly x: readonly number[];
  readonly w: readonly number[];
  /** 가장 넓은 줄 폭 — 한 줄도 못 채운 묶음은 이만큼만 차지해 옆 묶음과 나란히 선다 */
  readonly width: number;
  readonly height: number;
};

/**
 * GAL-001 원본 비율 줄 배치(justified rows, O(n)). 차례(시간순)를 그대로 두고 왼쪽부터 줄을 채운다.
 * 사진을 더 넣을지는 줄 높이가 목표에 더 가까운 쪽으로 정한다 — 넣으면 낮아지고, 빼면 높아진다.
 * 마지막 줄은 늘이지 않는다(한두 장이 거대해지지 않게).
 */
export function justify(ratios: readonly number[], width: number, target: number, gap: number): Justified {
  const rows: Row[] = [];
  const x: number[] = [];
  const w: number[] = [];
  if (!(width > 0 && target > 0)) return { rows, x, w, width: 0, height: 0 };
  let top = 0;
  let maxW = 0;
  const close = (start: number, end: number, sum: number, h: number) => {
    let left = 0;
    for (let i = start; i < end; i++) {
      x[i] = left;
      w[i] = clampRatio(ratios[i] ?? 1) * h;
      left += (w[i] ?? 0) + gap;
    }
    maxW = Math.max(maxW, Math.min(width, sum * h + gap * (end - start - 1)));
    rows.push({ start, end, top, h });
    top += h + gap;
  };
  let start = 0;
  let sum = 0;
  for (let i = 0; i < ratios.length; i++) {
    const r = clampRatio(ratios[i] ?? 1);
    const n = i - start + 1;
    if ((sum + r) * target + gap * (n - 1) < width) {
      sum += r;
      continue;
    }
    const withH = (width - gap * (n - 1)) / (sum + r);
    const withoutH = n > 1 ? (width - gap * (n - 2)) / sum : Number.POSITIVE_INFINITY;
    if (Math.abs(withH - target) <= Math.abs(withoutH - target)) {
      close(start, i + 1, sum + r, withH);
      start = i + 1;
      sum = 0;
    } else {
      close(start, i, sum, withoutH);
      start = i;
      sum = r;
    }
  }
  if (start < ratios.length) close(start, ratios.length, sum, target);
  return { rows, x, w, width: maxW, height: Math.max(0, top - gap) };
}

/** 화면 근처(위아래 overscan 화면)에 걸친 줄 범위. 줄 위치로 이분 탐색(O(log 줄)). */
export function offsetWindow(top: number, rows: readonly Row[], h: number, overscan = OVERSCAN): Range {
  if (!rows.length) return EMPTY;
  const lo = -h * overscan - top;
  const hi = h * (1 + overscan) - top;
  const first = (pred: (r: Row) => boolean) => {
    let a = 0;
    let b = rows.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (pred(rows[m] as Row)) b = m;
      else a = m + 1;
    }
    return a;
  };
  const from = first((r) => r.top + r.h > lo);
  const to = first((r) => r.top >= hi);
  return to > from ? [from, to] : EMPTY;
}
