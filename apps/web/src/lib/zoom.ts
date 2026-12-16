/**
 * GAL-001 8: 뷰어 확대의 핵심 계산(순수). 사진 중심 기준 `translate(x,y) scale(s)`.
 * 초점 고정 확대 · 가장자리 넘김 고무줄 · 놓으면 제자리로. DOM·시간 없음 → O(1).
 */
export type Zoom = Readonly<{ s: number; x: number; y: number }>;
export type Size = Readonly<{ w: number; h: number }>;
export type Frame = Readonly<{ stage: Size; pic: Size }>;

export const UNZOOMED: Zoom = { s: 1, x: 0, y: 0 };
/** 최대 배율 · 두 번 탭 배율 · 휠/키 한 단계 · 끄는 동안 허용하는 최소 배율(놓으면 1로) */
export const ZOOM = { max: 4, tap: 2.5, step: 1.25, floor: 0.7 } as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** iOS식 고무줄: 넘친 만큼 점점 덜 따라온다(dim 이상은 못 감). */
export const rubber = (over: number, dim: number) =>
  dim <= 0 ? 0 : (1 - 1 / ((Math.abs(over) * 0.55) / dim + 1)) * dim * Math.sign(over);

/** 배율 s에서 사진이 무대를 넘는 반쪽 길이 = 이동 한계. */
const reach = (f: Frame, s: number) => ({
  x: Math.max(0, (f.pic.w * s - f.stage.w) / 2),
  y: Math.max(0, (f.pic.h * s - f.stage.h) / 2),
});

/** 초점(fx,fy: 무대 중심 기준 px)을 화면에 고정한 채 k배. */
export function zoomAt(z: Zoom, k: number, fx: number, fy: number, f: Frame, live = false): Zoom {
  const s = clamp(z.s * k, live ? ZOOM.floor : 1, live ? ZOOM.max * 1.25 : ZOOM.max);
  const r = s / z.s;
  return fit({ s, x: fx - r * (fx - z.x), y: fy - r * (fy - z.y) }, f, live);
}

/** 이동을 한계 안으로. live면 한계 밖은 고무줄로 늦춘다(손가락이 끄는 중). */
export function fit(z: Zoom, f: Frame, live = false): Zoom {
  const s = live ? z.s : clamp(z.s, 1, ZOOM.max);
  if (!live && s <= 1) return UNZOOMED;
  const m = reach(f, s);
  const axis = (v: number, lim: number, dim: number) => {
    const c = clamp(v, -lim, lim);
    return live ? c + rubber(v - c, dim) : c;
  };
  return { s, x: axis(z.x, m.x, f.stage.w), y: axis(z.y, m.y, f.stage.h) };
}

/** 끈 만큼 옮김(고무줄 포함). */
export const pan = (z: Zoom, dx: number, dy: number, f: Frame): Zoom =>
  fit({ s: z.s, x: z.x + dx, y: z.y + dy }, f, true);

/** 두 번 탭·두 번 클릭: 확대 중이면 원래대로, 아니면 그 점을 tap배로. */
export const toggleAt = (z: Zoom, fx: number, fy: number, f: Frame): Zoom =>
  z.s > 1.01 ? UNZOOMED : zoomAt(z, ZOOM.tap / z.s, fx, fy, f);

/** 놓았을 때 자리: 한계·배율 범위 안으로. */
export const settle = (z: Zoom, f: Frame): Zoom => fit(z, f);

export const isZoomed = (z: Zoom) => z.s > 1.01;
