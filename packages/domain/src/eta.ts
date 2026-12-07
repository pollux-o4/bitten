/** JOB-002: 관측한 단계 속도로 남은 초를 계산한다. 기준점 이후 진행이 없으면 모른다. */
export function etaOf(
  now: { step: number; steps: number },
  since: { step: number; at: number } | undefined,
  at: number,
): number | undefined {
  if (!since || now.step <= since.step) return undefined;
  const perStep = (at - since.at) / (now.step - since.step);
  return Math.ceil((Math.max(0, now.steps - now.step) * perStep) / 1000);
}
