/** [0,1) 난수 원천. 장면 생성이 이것에만 기대므로 테스트는 씨앗을 고정한다. */
export type Rand = () => number;

/** 씨앗 고정 난수(mulberry32). */
export const seeded = (seed: number): Rand => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
