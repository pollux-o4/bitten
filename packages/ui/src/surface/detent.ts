const PROJECT_MS = 180;

/** heights는 오름차순 px, velocity는 높이가 커지는 쪽이 +(px/ms). 고른 멈춤의 순번. */
export function snapDetent(heights: readonly number[], height: number, velocity: number): number {
  const aim = height + velocity * PROJECT_MS;
  let best = 0;
  for (let i = 1; i < heights.length; i++)
    if (Math.abs((heights[i] ?? 0) - aim) < Math.abs((heights[best] ?? 0) - aim)) best = i;
  return best;
}

/** 멈춤 밖으로 끌면 고무줄처럼 무거워진다. */
export function rubber(height: number, min: number, max: number): number {
  if (height > max) return max + Math.sqrt(height - max) * 2;
  if (height < min) return min - Math.sqrt(min - height) * 2;
  return height;
}
