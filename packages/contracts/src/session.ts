// HOST-006 7: 시간이 정해진 호스트의 남은 시간 판정 하나(host 판정·web 알림·자원 타일이 함께 쓴다).
export type SessionPhase = 'ok' | 'ending' | 'ended';
export const SESSION_WARN_MS = 15 * 60_000;

export function sessionLeft(endsAt: number, now: number): { phase: SessionPhase; leftMs: number; minutes: number } {
  const leftMs = Math.max(0, endsAt - now);
  const phase: SessionPhase = leftMs === 0 ? 'ended' : leftMs <= SESSION_WARN_MS ? 'ending' : 'ok';
  return { phase, leftMs, minutes: Math.ceil(leftMs / 60_000) };
}
