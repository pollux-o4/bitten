// WF-002 그래프 지도의 보기 영역 계산(순수 함수). 화면 상태는 useCamera, 이벤트는 mapGestures가 맡는다.
// 규칙 하나로 돈다: 보기 상자 = frameAt(가운데 둘 점, 배율, 칸, 빈 자리). 맞추기·따라가기·칸 크기 바뀜이 모두 이것을 쓴다.
import { type Box, centerOf, clamp, type Pt, type Size } from './box';

/** 지도를 덮는 떠 있는 면의 두께(화면 px): 위 도구 막대 · 오른쪽 인스펙터 · 아래 시트·탭 바. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
}

/**
 * 덮이지 않은 자리(화면 px). 덮는 면이 아무리 커도 남은 칸이 아주 작아져 지도를 몰아넣지 않게 두께를 묶는다:
 * 위 1/3 · 오른쪽 1/2 · 아래 0.7(시트를 반 넘게 올려도 그 위 남은 칸 기준).
 */
export function freeArea(size: Size, inset: Insets): Box {
  const top = Math.min(inset.top, size.h / 3);
  const right = Math.min(inset.right, size.w / 2);
  const bottom = Math.min(inset.bottom, size.h * 0.7);
  return { x: 0, y: top, w: Math.max(1, size.w - right), h: Math.max(1, size.h - top - bottom) };
}

/** 그래프 점 p를 빈 자리 가운데에 두는 보기 상자. unit = 화면 1px당 그래프 단위. */
export function frameAt(p: Pt, unit: number, size: Size, area: Box): Box {
  const c = centerOf(area);
  return { x: p.x - c.x * unit, y: p.y - c.y * unit, w: size.w * unit, h: size.h * unit };
}

/** 빈 자리에 보이는 그래프 상자. */
export const seenIn = (view: Box, unit: number, area: Box): Box => ({
  x: view.x + area.x * unit,
  y: view.y + area.y * unit,
  w: area.w * unit,
  h: area.h * unit,
});

/**
 * b를 빈 자리에 맞춘 보기 상자.
 * maxUnit: 배율 하한(1 = 100%보다 작게 줄이지 않음). 큰 그래프가 읽을 수 없게 줄어드는 것을 막는다.
 * start: 그 하한에 걸려 다 담지 못하는 축에서 먼저 보일 상자. 없으면 그래프 시작(왼쪽·위).
 */
export function fitView(
  b: Box,
  size: Size,
  area: Box,
  { maxUnit = Number.POSITIVE_INFINITY, start }: { maxUnit?: number | undefined; start?: Box | undefined } = {},
): Box {
  const unit = Math.min(maxUnit, Math.max(b.w / area.w, b.h / area.h));
  const p = {
    x: axisCenter(b.x, b.w, area.w * unit, start?.x, start?.w),
    y: axisCenter(b.y, b.h, area.h * unit, start?.y, start?.h),
  };
  return frameAt(p, unit, size, area);
}

/** 첫 상자 좌우에 남기는 여백(비율). */
const ENTRY_MARGIN = 1.06;
/** 들어갈 때의 배율(화면 1px당 그래프 단위): full이되, 첫 상자가 room(px)보다 넓으면 다 보일 때까지 least까지 줄인다. */
export const entryUnit = (w: number, room: number, scale: { full: number; least: number }): number =>
  clamp((w * ENTRY_MARGIN) / room, 1 / scale.full, 1 / scale.least);

/** 한 축: 길이 room인 창의 가운데. 다 담기면 [from, from + len] 가운데, 넘치면 start 가운데(창보다 길면 그 시작부터), 밖으로는 안 나간다. */
function axisCenter(from: number, len: number, room: number, start = from, size = 0): number {
  if (len <= room) return from + len / 2;
  const at = size > room ? start : start + size / 2 - room / 2;
  return clamp(at, from, from + len - room) + room / 2;
}

/** (cx, cy)를 고정점으로 factor배 확대·축소. 너비는 [min, max]로 묶는다. */
export function zoomAt(v: Box, factor: number, cx: number, cy: number, min: number, max: number): Box {
  const w = Math.min(max, Math.max(min, v.w * factor));
  const k = w / v.w;
  return { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h: v.h * k };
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
