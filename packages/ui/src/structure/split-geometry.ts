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

/** 조각 안 그림 틀: 무대 원점에 고정(조각 위치만큼 거꾸로 밀기). 갈라지면 두 칸을 다 덮게 늘어나 끊기지 않음. */
export const frameOf = (piece: Box, w: number, h: number): Box => ({
  left: -piece.left,
  top: -piece.top,
  width: w,
  height: h,
});
