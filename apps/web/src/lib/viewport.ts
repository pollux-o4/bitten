// WF-002 그래프 지도의 보기 영역 계산(순수 함수). 화면 상태·이벤트는 usePanZoom이 맡는다.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 상자들을 모두 담는 상자 + 여백. 한 번 훑기, 추가 배열 없음. O(n) 시간 · O(1) 공간. 비었으면 기본 상자. */
export function boundsOf(boxes: Iterable<Box>, pad = 0): Box {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  if (x0 > x1) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}

/**
 * b 전체가 보이면서 화면 비율(aspect = 높이/너비)과 같은 상자(가운데 정렬).
 * viewBox와 화면 비율이 같아야 화면 px ↔ 그래프 단위가 한 비율이 되어 끌기·확대·글자 크기 계산이 맞는다.
 */
export function fitBox(b: Box, aspect: number): Box {
  if (!aspect || !Number.isFinite(aspect)) return { ...b };
  const h = Math.max(b.h, b.w * aspect);
  const w = h / aspect;
  return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h };
}

/** 아래 띠(시트)가 덮을 수 있다고 보는 최대 비율: 시트를 반 넘게 올려도 그 위 남은 칸 기준으로 맞추고, 그 이상은 아주 작은 칸에 몰아넣지 않는다. */
export const BOTTOM_MAX = 0.7;

/**
 * 화면(wPx × hPx) 위쪽 topPx·오른쪽 rightPx·아래쪽 bottomPx를 비우고 b를 남은 영역에 맞춘 보기 상자. 비운 띠도 보기 상자에 들어가 화면 비율은 그대로다.
 * 지도 위에 뜬 도구 막대(위)·떠 있는 인스펙터(오른쪽)·캔버스 위에 뜬 탭 바(아래)가 노드를 가리지 않게 한다.
 * maxUnit: 화면 1px당 그래프 단위의 상한(1 = 100%보다 작게 줄이지 않음). 큰 그래프가 읽을 수 없게 줄어드는 것을 막는다.
 * start: 그 상한에 걸려 다 담지 못할 때 먼저 보일 상자. 없으면 그래프 시작(왼쪽·위).
 */
export function fitInset(
  b: Box,
  wPx: number,
  hPx: number,
  topPx: number,
  rightPx = 0,
  bottomPx = 0,
  maxUnit = Number.POSITIVE_INFINITY,
  start?: Box,
): Box {
  const top = Math.min(topPx, hPx / 3);
  const bottom = Math.min(bottomPx, hPx * BOTTOM_MAX);
  const right = Math.min(rightPx, wPx / 2);
  const [aw, ah] = [wPx - right || 1, hPx - top - bottom];
  const f = fitBox(b, ah / aw);
  const k = f.w / aw;
  if (k <= maxUnit) return { x: f.x, y: f.y - top * k, w: wPx * k, h: hPx * k };
  // 다 담으면 maxUnit보다 작아질 때: 그 배율에 멈추고, 넘치는 축은 먼저 보일 상자(start)로 간다.
  const m = maxUnit;
  const x = b.w <= aw * m ? b.x - (aw * m - b.w) / 2 : startAt(b.x, b.w, aw * m, start?.x, start?.w);
  const y = b.h <= ah * m ? b.y - (ah * m - b.h) / 2 : startAt(b.y, b.h, ah * m, start?.y, start?.h);
  return { x, y: y - top * m, w: wPx * m, h: hPx * m };
}

/** 한 축: 길이 room인 창을 [from, from + len] 안에서 start 가운데에 둔다(창보다 길면 start의 시작부터). */
function startAt(from: number, len: number, room: number, start = from, size = 0): number {
  const at = size > room ? start : start + size / 2 - room / 2;
  return Math.min(from + len - room, Math.max(from, at));
}

/** (cx, cy)를 고정점으로 factor배 확대·축소. 너비는 [min, max]로 묶는다. */
export function zoomAt(v: Box, factor: number, cx: number, cy: number, min: number, max: number): Box {
  const w = Math.min(max, Math.max(min, v.w * factor));
  const k = w / v.w;
  return { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h: v.h * k };
}

/**
 * 칸 크기가 바뀔 때 배율(그래프 단위/px)과 보이는 영역 가운데를 지킨 새 보기 상자.
 * freeW·freeW2는 가려지지 않은 너비 비율(0~1) — 오른쪽에 뜬 패널 띠를 뺀 영역의 가운데를 지킨다.
 */
export function resizeKeep(v: Box, wPx: number, wPx2: number, hPx2: number, free = 1, free2 = free): Box {
  const u = v.w / (wPx || 1);
  const cx = v.x + (v.w * free) / 2;
  const cy = v.y + v.h / 2;
  const w = wPx2 * u;
  const h = hPx2 * u;
  return { x: cx - (w * free2) / 2, y: cy - h / 2, w, h };
}

/** 줄·쪽 단위 휠(deltaMode 1·2)을 px로. */
const LINE_PX = 16;
/**
 * 휠 한 번을 화면 이동 px로(업계 캔버스 규칙: 휠 = 위아래, Shift+휠 = 좌우).
 * Shift를 누르면 브라우저에 따라 deltaY로 오거나(Linux·Windows) 이미 deltaX로 온다(macOS): 둘 다 가로로 모은다.
 */
export function wheelPan(
  e: { deltaX: number; deltaY: number; deltaMode: number; shiftKey: boolean },
  pagePx: number,
): { dx: number; dy: number } {
  const k = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pagePx : 1;
  const dx = e.deltaX * k;
  const dy = e.deltaY * k;
  return e.shiftKey && !dx ? { dx: dy, dy: 0 } : { dx, dy };
}

/**
 * 마우스 휠 눈금인가(부드럽게 풀어 줄 이동). 트랙패드는 작은 px 조각이 잦게 와 그대로 따른다.
 * 근거: 줄·쪽 단위이거나, 한 축만 정수로 크게(≥ 50px) 온다.
 */
export function isWheelNotch(e: { deltaX: number; deltaY: number; deltaMode: number }): boolean {
  if (e.deltaMode !== 0) return true;
  const d = e.deltaX || e.deltaY;
  return (!e.deltaX || !e.deltaY) && Number.isInteger(d) && Math.abs(d) >= 50;
}
