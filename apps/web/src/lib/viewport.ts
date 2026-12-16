// WF-002
import { type Box, centerOf, clamp, type Pt, type Size } from './box';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
}

/** 덮는 면이 커도 지도가 과도하게 좁아지지 않게 상한(위 1/3·오른쪽 1/2·아래 0.7) 적용. */
export function freeArea(size: Size, inset: Insets): Box {
  const top = Math.min(inset.top, size.h / 3);
  const right = Math.min(inset.right, size.w / 2);
  const bottom = Math.min(inset.bottom, size.h * 0.7);
  return { x: 0, y: top, w: Math.max(1, size.w - right), h: Math.max(1, size.h - top - bottom) };
}

export function frameAt(p: Pt, unit: number, size: Size, area: Box): Box {
  const c = centerOf(area);
  return { x: p.x - c.x * unit, y: p.y - c.y * unit, w: size.w * unit, h: size.h * unit };
}

export const seenIn = (view: Box, unit: number, area: Box): Box => ({
  x: view.x + area.x * unit,
  y: view.y + area.y * unit,
  w: area.w * unit,
  h: area.h * unit,
});

/** maxUnit으로 큰 그래프의 과도한 축소 방지; 넘치면 start(없으면 시작점) 기준. */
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

const ENTRY_MARGIN = 1.06;
export const entryUnit = (w: number, room: number, scale: { full: number; least: number }): number =>
  clamp((w * ENTRY_MARGIN) / room, 1 / scale.full, 1 / scale.least);

function axisCenter(from: number, len: number, room: number, start = from, size = 0): number {
  if (len <= room) return from + len / 2;
  const at = size > room ? start : start + size / 2 - room / 2;
  return clamp(at, from, from + len - room) + room / 2;
}

export function zoomAt(v: Box, factor: number, cx: number, cy: number, min: number, max: number): Box {
  const w = Math.min(max, Math.max(min, v.w * factor));
  const k = w / v.w;
  return { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h: v.h * k };
}

const LINE_PX = 16;
/** Shift+휠은 브라우저별로 deltaY(Linux·Windows) 또는 deltaX(macOS)로 와 둘 다 가로로 모은다. */
export function wheelPan(
  e: { deltaX: number; deltaY: number; deltaMode: number; shiftKey: boolean },
  pagePx: number,
): { dx: number; dy: number } {
  const k = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pagePx : 1;
  const dx = e.deltaX * k;
  const dy = e.deltaY * k;
  return e.shiftKey && !dx ? { dx: dy, dy: 0 } : { dx, dy };
}

/** 마우스 휠 눈금 판별(트랙패드는 작은 px 조각이 잦게 옴). */
export function isWheelNotch(e: { deltaX: number; deltaY: number; deltaMode: number }): boolean {
  if (e.deltaMode !== 0) return true;
  const d = e.deltaX || e.deltaY;
  return (!e.deltaX || !e.deltaY) && Number.isInteger(d) && Math.abs(d) >= 50;
}
