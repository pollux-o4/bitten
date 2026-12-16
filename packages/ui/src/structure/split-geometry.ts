export type Box = { left: number; top: number; width: number; height: number };

export type StageGeometry = {
  idleH: number;
  naturalH: number;
  layerH: number;
  marginBottom: number;
  clips: readonly [string, string];
};

export const IDLE_RATIO = 3 / 4;

/** 반씩 자르면 경계 안티앨리어싱 반투명 겹침(이음선)이 생겨 전체를 겹친다. */
const idleWindow = (w: number, h: number): Box => ({ left: 0, top: 0, width: w, height: h });

const naturalHeight = ([a, b]: readonly [Box, Box]) => Math.max(a.top + a.height, b.top + b.height);

/** 무대 고정 그림 위 창(clip-path inset): 그림은 그대로 두고 창만 전환해 레이아웃 없이 이동. */
export const windowOf = (piece: Box, w: number, h: number, r: string): string => {
  // 중간 배열 할당 없이 정수 픽셀 여백 계산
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

export const stageGeometry = (
  width: number,
  tiles: readonly [Box, Box],
  split: boolean,
  radius: string,
  /** 옆 열에 맞출 최소 높이(px): 대기 그림이 그만큼 늘어난다. */
  fill = 0,
): StageGeometry => {
  const idleH = Math.max(width * IDLE_RATIO, fill);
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
