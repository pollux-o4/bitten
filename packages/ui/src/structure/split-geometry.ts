/**
 * 분할 무대(BSplitStage)의 기하 정본: DOM 없는 순수 계산이라 측정과 분리해 시험한다. 모두 O(1).
 * 대기 사각형(폭 × 높이) 하나를 두 조각으로 나누고, 그림은 무대 기준에 고정한 채 조각이 창처럼 움직인다.
 */
export type Box = { left: number; top: number; width: number; height: number };

/**
 * 붙은 상태의 창: 두 조각 모두 대기 사각형 전체. 반씩 자르면 맞닿은 경계의 안티앨리어싱 픽셀이
 * 양쪽에서 반투명으로 겹쳐(α 0.5 + 0.5 → 0.75) 배경이 비치는 이음선이 생긴다. 같은 그림을 통째로 겹치면 경계 자체가 없다.
 * 갈라질 때는 각 창이 전체에서 제 칸으로 줄어들어 가운데부터 벌어진다.
 */
export const idleWindow = (w: number, h: number): Box => ({ left: 0, top: 0, width: w, height: h });

/** 두 칸이 차지하는 실제 높이(아래 끝). */
export const naturalHeight = ([a, b]: readonly [Box, Box]) => Math.max(a.top + a.height, b.top + b.height);

/**
 * 조각 = 무대에 고정된 그림 위의 창(clip-path inset). 그림은 크기·위치가 그대로라 다시 그리지 않고,
 * 창 모양만 전환해 레이아웃 없이 움직인다. 층 크기는 w × h.
 */
export const windowOf = (piece: Box, w: number, h: number, r: string): string => {
  // 모서리 좌표를 정수 픽셀로 맞춘 뒤 여백을 잰다.
  const [x1, x2, y1, y2] = [piece.left, piece.left + piece.width, piece.top, piece.top + piece.height].map(
    Math.round,
  ) as [number, number, number, number];
  const f = (n: number) => `${Math.max(0, n)}px`;
  return `inset(${f(y1)} ${f(w - x2)} ${f(h - y2)} ${f(x1)} round ${r})`;
};
