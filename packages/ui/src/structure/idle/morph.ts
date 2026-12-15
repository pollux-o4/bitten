import type { Rand } from './rand';

/**
 * 녹은 빛 윤곽(UI-006 대기 그림): 극좌표 반지름을 느린 사인 물결(2·3·4 갈래)의 합으로 정해
 * 모양이 끊김 없이 변하고, 중심도 느린 사인으로 표류한다. 단위는 구슬 반지름 1, 원점은 구슬 중심.
 * 시간 복잡도 O(덩어리 × 점 × 물결), 각도 표는 한 번만 만든다.
 */
export type Point = readonly [number, number];
type Wave = { lobes: number; amp: number; speed: number; phase: number };
type Blob = { base: number; waves: Wave[]; reach: number; freq: Point; offset: Point };
export type Scene = { blobs: Blob[]; t0: number };

/** 덩어리 모양 종류: 바깥 흐름과 속의 뜨거운 심. */
const KINDS = [
  { base: 0.62, amp: 0.14, reach: 0.14 },
  { base: 0.3, amp: 0.18, reach: 0.24 },
] as const;
const LOBES = [2, 3, 4] as const;
const K = 12;
const TAU = Math.PI * 2;
const ANGLES: readonly { c: number; s: number; a: number }[] = Array.from({ length: K }, (_, k) => {
  const a = (k / K) * TAU;
  return { c: Math.cos(a), s: Math.sin(a), a };
});

export const createScene = (rand: Rand): Scene => {
  const range = (a: number, b: number) => a + rand() * (b - a);
  return {
    t0: range(0, 1000),
    blobs: KINDS.map(({ base, amp, reach }) => ({
      base,
      reach,
      waves: LOBES.map((lobes, i) => ({
        lobes,
        amp: (amp / (i + 1)) * base,
        speed: range(0.25, 0.6) * (rand() < 0.5 ? -1 : 1),
        phase: range(0, TAU),
      })),
      freq: [range(0.05, 0.12) * TAU, range(0.05, 0.12) * TAU],
      offset: [range(0, TAU), range(0, TAU)],
    })),
  };
};

const outline = (b: Blob, t: number): Point[] => {
  const cx = Math.sin(t * b.freq[0] + b.offset[0]) * b.reach;
  const cy = Math.sin(t * b.freq[1] + b.offset[1]) * b.reach;
  return ANGLES.map(({ c, s, a }) => {
    let r = b.base;
    for (const w of b.waves) r += w.amp * Math.sin(w.lobes * a + w.speed * t + w.phase);
    return [cx + c * r, cy + s * r];
  });
};

/** 장면 시각 t(초)의 덩어리별 윤곽 점. */
export const pointsAt = (scene: Scene, t: number): Point[][] => scene.blobs.map((b) => outline(b, scene.t0 + t));

/** 닫힌 점 고리를 Catmull-Rom → 3차 베지어로 잇는 SVG 경로. */
const smoothClosedPath = (pts: readonly Point[]): string => {
  const n = pts.length;
  const P = (i: number): Point => pts[(i + n) % n] ?? [0, 0];
  const f = (v: number) => v.toFixed(4);
  const start = P(0);
  let d = `M${f(start[0])} ${f(start[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
};

export const pathsAt = (scene: Scene, t: number): string[] => pointsAt(scene, t).map(smoothClosedPath);
