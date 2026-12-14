/**
 * 분할 무대(BSplitStage)의 기하 정본: DOM 없는 순수 계산이라 측정과 분리해 시험한다. 모두 O(1).
 * 대기 사각형(폭 × 높이) 하나를 두 조각으로 나누고, 그림은 무대 기준에 고정한 채 조각이 창처럼 움직인다.
 */
export type Box = { left: number; top: number; width: number; height: number };
export type Axis = 'x' | 'y';

/** 대기 사각형을 두 조각으로: x는 반씩, y는 두 칸 높이 비율대로(조각이 칸으로 갈 때 덜 늘어나게). */
export function idlePieces(axis: Axis, w: number, h: number, tiles?: readonly [Box, Box]): [Box, Box] {
  if (axis === 'x')
    return [
      { left: 0, top: 0, width: w / 2, height: h },
      { left: w / 2, top: 0, width: w / 2, height: h },
    ];
  const [a, b] = tiles ?? [];
  const r = a && b && a.height + b.height > 0 ? a.height / (a.height + b.height) : 0.5;
  return [
    { left: 0, top: 0, width: w, height: h * r },
    { left: 0, top: h * r, width: w, height: h * (1 - r) },
  ];
}

/** 두 칸이 차지하는 실제 높이(아래 끝). */
export const naturalHeight = ([a, b]: readonly [Box, Box]) => Math.max(a.top + a.height, b.top + b.height);

/** 모서리 둥글림(왼위·오른위·오른아래·왼아래): 붙은 조각은 맞닿은 쪽이 각져 한 장으로 보인다. */
export const cornersOf = (axis: Axis, i: 0 | 1, merged: boolean): [boolean, boolean, boolean, boolean] => {
  if (!merged) return [true, true, true, true];
  if (axis === 'x') return i === 0 ? [true, false, false, true] : [false, true, true, false];
  return i === 0 ? [true, true, false, false] : [false, false, true, true];
};

/**
 * 조각 = 무대에 고정된 그림 위의 창(clip-path inset). 그림은 크기·위치가 그대로라 다시 그리지 않고,
 * 창 모양만 전환해 레이아웃 없이 움직인다. 층 크기는 w × h.
 */
export const windowOf = (piece: Box, w: number, h: number, round: readonly boolean[], r: string): string => {
  // 모서리 좌표를 정수 픽셀로 맞춘 뒤 여백을 잰다: 맞닿은 두 창이 같은 경계 좌표를 공유해 틈·겹침이 0이 된다.
  const [x1, x2, y1, y2] = [piece.left, piece.left + piece.width, piece.top, piece.top + piece.height].map(
    Math.round,
  ) as [number, number, number, number];
  const f = (n: number) => `${Math.max(0, n)}px`;
  const radii = round.map((on) => (on ? r : '0px')).join(' ');
  return `inset(${f(y1)} ${f(w - x2)} ${f(h - y2)} ${f(x1)} round ${radii})`;
};
