/** 엔진에서 받은 단계 수로 진행률(0~1)을 계산한다. */
export function progressOf(step: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, step / total));
}
