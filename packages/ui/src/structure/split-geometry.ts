/**
 * 분할 무대(BSplitStage)의 기하 정본(SSoT): DOM 없는 순수 계산이라 측정과 분리해 시험한다. 모두 O(1).
 * 대기 사각형(폭 × 높이) 하나를 두 조각으로 나누고, 그림은 무대 기준에 고정한 채 조각이 창처럼 움직인다.
 */
export type Box = { left: number; top: number; width: number; height: number };

export type StageGeometry = {
  idleH: number;
  naturalH: number;
  layerH: number;
  marginBottom: number;
  clips: readonly [string, string];
};

/** 대기 사각형의 세로/가로 비율(4:3). */
export const IDLE_RATIO = 3 / 4;

/**
 * 붙은 상태의 창: 두 조각 모두 대기 사각형 전체. 반씩 자르면 맞닿은 경계의 안티앨리어싱 픽셀이
 * 양쪽에서 반투명으로 겹쳐(α 0.5 + 0.5 → 0.75) 배경이 비치는 이음선이 생긴다. 같은 그림을 통째로 겹치면 경계 자체가 없다.
 * 갈라질 때는 각 창이 전체에서 제 칸으로 줄어들어 가운데부터 벌어진다.
 */
const idleWindow = (w: number, h: number): Box => ({ left: 0, top: 0, width: w, height: h });

/** 두 칸이 차지하는 실제 높이(아래 끝). */
const naturalHeight = ([a, b]: readonly [Box, Box]) => Math.max(a.top + a.height, b.top + b.height);

/**
 * 조각 = 무대에 고정된 그림 위의 창(clip-path inset). 그림은 크기·위치가 그대로라 다시 그리지 않고,
 * 창 모양만 전환해 레이아웃 없이 움직인다. 층 크기는 w × h.
 */
export const windowOf = (piece: Box, w: number, h: number, r: string): string => {
  // 모서리 좌표를 정수 픽셀로 맞춘 뒤 여백을 잰다(중간 배열 할당 없음).
  const x1 = Math.round(piece.left);
  const x2 = Math.round(piece.left + piece.width);
  const y1 = Math.round(piece.top);
  const y2 = Math.round(piece.top + piece.height);
  const top = Math.max(0, y1);
  const right = Math.max(0, w - x2);
  const bottom = Math.max(0, h - y2);
  const left = Math.max(0, x1);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${r})`;
};

/**
 * 분할 무대의 모든 기하 파생값(대기 높이·자연 높이·층 높이·아래 여백 보정·두 창 clip-path)을 한 번에 계산한다.
 * 대기(merged) 상태에서는 대기 사각형 창을 한 번 계산해 두 창에 동일하게 적용하므로 이음선이 0이다.
 */
export const stageGeometry = (
  width: number,
  tiles: readonly [Box, Box],
  split: boolean,
  radius: string,
): StageGeometry => {
  const idleH = width * IDLE_RATIO;
  const naturalH = naturalHeight(tiles);
  const layerH = Math.max(idleH, naturalH);
  const marginBottom = split ? 0 : idleH - naturalH;
  if (!split) {
    const merged = windowOf(idleWindow(width, idleH), width, layerH, radius);
    return { idleH, naturalH, layerH, marginBottom, clips: [merged, merged] };
  }
  return {
    idleH,
    naturalH,
    layerH,
    marginBottom,
    clips: [windowOf(tiles[0], width, layerH, radius), windowOf(tiles[1], width, layerH, radius)],
  };
};
