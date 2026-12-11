// 상자·점 기하(순수 함수). 지도·미니맵·가이드·카메라가 같은 모양을 쓴다.

export interface Pt {
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Box extends Pt, Size {}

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

export const centerOf = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** 점이 상자 안에 있는가. */
export const encloses = (b: Box, p: Pt) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/** inner가 outer 안에 다 들어 있는가. */
export const holds = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

/** b를 area 안으로 자른다. 겹치지 않으면 area의 가장 가까운 변에 붙은 빈 상자. */
export function clipTo(b: Box, area: Box): Box {
  const x = clamp(b.x, area.x, area.x + area.w);
  const y = clamp(b.y, area.y, area.y + area.h);
  return {
    x,
    y,
    w: clamp(b.x + b.w, area.x, area.x + area.w) - x,
    h: clamp(b.y + b.h, area.y, area.y + area.h) - y,
  };
}

/** SVG rect 속성. 상자를 그대로 v-bind하면 w·h는 무시되어 아무것도 그려지지 않는다: 그릴 때는 늘 이것을 거친다. */
export const svgRect = (b: Box) => ({ x: b.x, y: b.y, width: b.w, height: b.h });

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
