// LIC-001 4~6: 이용 등급 판정. 시각은 모두 ms, 네트워크·시계 접근 없이 값만 받는다.

const DAY_MS = 24 * 60 * 60 * 1000;
export const TRIAL_MS = 14 * DAY_MS;
/** LIC-001 8: 결제 기간 끝(expiresAt) 뒤 유예. 카드 재시도·오프라인 갱신 지연을 흡수하고 한 달 더 쓰기는 막는 선. */
export const GRACE_MS = 3 * DAY_MS;
export type Tier = 'free' | 'trial' | 'pro';
export interface LicenseTerm {
  readonly expiresAt?: number | undefined;
}
export interface TierInput {
  readonly license?: LicenseTerm | undefined;
  readonly firstImageAt?: number | undefined;
  readonly now: number;
  /** LIC-001 9: 이 기기가 지금까지 본 가장 늦은 시각. 시계를 되돌려도 만료가 늦춰지지 않게 라이선스 판정은 max(now, seenAt)로. */
  readonly seenAt?: number | undefined;
}

/** pro > trial > free. 체험 시작보다 이른 now(시계 되돌림)는 체험 끝으로 본다. */
export function tierOf({ license, firstImageAt, now, seenAt }: TierInput): Tier {
  const at = Math.max(now, seenAt ?? now);
  if (license && (license.expiresAt === undefined || at < license.expiresAt + GRACE_MS)) return 'pro';
  if (firstImageAt === undefined || now < firstImageAt) return 'free';
  return now - firstImageAt < TRIAL_MS ? 'trial' : 'free';
}

/** LIC-001 8: 유예 중이면 유예가 끝나는 시각(화면 배너용), 아니면 undefined. */
export function graceEndsAt({ license, now, seenAt }: TierInput): number | undefined {
  const at = Math.max(now, seenAt ?? now);
  const end = license?.expiresAt;
  return end !== undefined && at >= end && at < end + GRACE_MS ? end + GRACE_MS : undefined;
}

// LIC-002·LIC-003: Pro 기능 잠금. 잠글 기능 목록의 정본은 여기 한 곳.
export const PRO_FEATURES = ['multiEngine', 'mcp', 'share'] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];
export type Paywall = 'on' | 'off';
/** 베타 기본은 off: 후원 = 응원·조기 참여. 정식 출시 결정 때 on. */
export const PAYWALL: Paywall = 'off';

/** 지금 등급에서 잠긴 기능. 체험은 Pro와 같다. */
export const lockedFeatures = (tier: Tier, paywall: Paywall): ProFeature[] =>
  paywall === 'on' && tier === 'free' ? [...PRO_FEATURES] : [];
