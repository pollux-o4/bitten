import type { InjectionKey, Ref } from 'vue';

/** 날짜 묶음 안 줄 사이(px). 더미 뒤 장이 비치는 틈이고, 줄 높이 계산과 CSS(--pgrp-row-gap)가 함께 쓰는 하나의 값. */
export const ROW_GAP = 10;

/**
 * 창 렌더링: 화면 위아래로 이만큼(화면 높이 배) 더 그려 둔다. 스크롤 한 번에 새로 그릴 줄이 생겨도 빈 칸이 보이지 않게.
 * 1이면 위아래 한 화면씩 — 보이는 칸 수에 비례(O(화면))하고 전체 장 수와 무관하다.
 */
const OVERSCAN = 1;

/** [from, to) 범위(줄 또는 칸). */
export type Range = readonly [number, number];
export const EMPTY: Range = [0, 0];
const isEmpty = (r: Range) => r[1] <= r[0];

/**
 * 묶음 칸 영역의 화면 기준 위치(top)와 줄 간격(pitch = 칸 + 줄 사이)에서 닿는 줄 범위. O(1).
 * 화면 높이 h의 위아래 overscan 배까지 닿는 줄만 고른다(0이면 지금 보이는 줄만). 닿는 줄이 없으면 빈 범위.
 */
export function rowWindow(top: number, rows: number, pitch: number, h: number, overscan = OVERSCAN): Range {
  if (rows <= 0 || pitch <= 0) return EMPTY;
  const lo = -h * overscan - top;
  const hi = h * (1 + overscan) - top;
  const from = Math.max(0, Math.floor(lo / pitch));
  const to = Math.min(rows, Math.ceil(hi / pitch));
  return to > from ? [from, to] : EMPTY;
}

export const sameRange = (a: Range, b: Range) => a[0] === b[0] && a[1] === b[1];

/**
 * 한 프레임 동안 그린 칸 범위(cur)를 목표(target) 쪽으로 옮긴다(나눠 그리기, Time slicing).
 * - 목표 밖 칸은 곧바로 뺀다. 지금 화면에 보이는 칸(core)은 예산과 무관하게 곧바로 넣는다(빈 칸이 보이면 안 된다).
 * - 나머지(화면 밖 여유분)는 budget 칸까지만 늘린다: 스크롤 한 번에 수십 칸을 한 프레임에 그리지 않는다.
 * 범위는 늘 이어져 있다(사이가 빈 범위는 만들지 않는다). O(1). used = 새로 그린 칸 수.
 */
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

/** 한 줄에 놓이는 칸 수: 칸이 줄 폭보다 적은 묶음은 그만큼만 넓다. */
export const rowSpan = (n: number, cols: number) => Math.max(1, Math.min(n, cols));

/** 칸 폭(px): 흐름 폭에서 열 사이를 빼고 열 수로 나눈다. CSS의 --cell 계산과 같은 식. */
export const cellSize = (width: number, cols: number, gap: number) =>
  cols > 0 ? Math.max(0, (width - (cols - 1) * gap) / cols) : 0;

/** 묶음이 흐름에 알리는 손잡이(Observer). 흐름은 스크롤·재배치·프레임마다 이것만 부른다. */
export type GroupHandle = {
  /** 지금 자리로 목표 범위를 다시 정하고, 화면에 보이는 칸은 곧바로 그린다. force면 화면 밖으로 알려진 묶음도 잰다(재배치 직후). */
  measure: (force?: boolean) => void;
  /** 이번 프레임 예산(칸 수) 안에서 목표 쪽으로 더 그린다. 새로 그린 칸 수를 돌려준다. */
  step: (budget: number) => number;
  /** 목표만큼 다 그렸는가. */
  settled: () => boolean;
};

/** BPhotoFlow → BPhotoGroup 계약(Mediator). 묶음은 열 수·줄 간격을 읽고, 칸이 바뀌기 직전에 재배치를 알린다. */
export type PhotoFlowContext = {
  cols: Readonly<Ref<number>>;
  /** 줄 간격(px) = 칸 폭 + ROW_GAP. 아직 재지 못했으면 0. */
  pitch: () => number;
  register: (g: GroupHandle) => () => void;
  /** 덜 그린 묶음이 있다: 다음 프레임에 예산만큼 더 그리게 한다. */
  schedule: () => void;
  /** 칸 목록이 곧 바뀐다: 지금 자리를 기억해 두었다가 바뀐 뒤 옛 자리에서 잇는다(FLIP). */
  relayout: () => void;
};
export const PHOTO_FLOW: InjectionKey<PhotoFlowContext> = Symbol('photo-flow');
