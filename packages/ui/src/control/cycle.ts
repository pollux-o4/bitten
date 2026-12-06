/** 목록 안에서 현재 값으로부터 delta만큼 순환 이동한 값을 돌려준다. 목록이 비면 undefined. O(n)(indexOf). */
export function cycle<T>(options: readonly T[], current: T, delta: number): T | undefined {
  const n = options.length;
  if (n === 0) return undefined;
  const i = options.indexOf(current);
  return options[((((i < 0 ? 0 : i) + delta) % n) + n) % n];
}
