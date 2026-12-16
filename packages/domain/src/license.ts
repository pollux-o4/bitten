// LIC-001 4~6

const DAY_MS = 24 * 60 * 60 * 1000;
export const TRIAL_MS = 14 * DAY_MS;
// LIC-001 8
export const GRACE_MS = 3 * DAY_MS;
export type Tier = 'free' | 'trial' | 'pro';
export interface LicenseTerm {
  readonly expiresAt?: number | undefined;
}
export interface TierInput {
  readonly license?: LicenseTerm | undefined;
  readonly firstImageAt?: number | undefined;
  readonly now: number;
  // LIC-001 9
  readonly seenAt?: number | undefined;
}

/** pro > trial > free. 체험 시작보다 이른 now(시계 되돌림)는 체험 끝으로 본다. */
export function tierOf({ license, firstImageAt, now, seenAt }: TierInput): Tier {
  const at = Math.max(now, seenAt ?? now);
  if (license && (license.expiresAt === undefined || at < license.expiresAt + GRACE_MS)) return 'pro';
  if (firstImageAt === undefined || now < firstImageAt) return 'free';
  return now - firstImageAt < TRIAL_MS ? 'trial' : 'free';
}

// LIC-001 8
export function graceEndsAt({ license, now, seenAt }: TierInput): number | undefined {
  const at = Math.max(now, seenAt ?? now);
  const end = license?.expiresAt;
  return end !== undefined && at >= end && at < end + GRACE_MS ? end + GRACE_MS : undefined;
}

// LIC-002 · LIC-003
export const PRO_FEATURES = ['multiEngine', 'mcp', 'share'] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];
export type Paywall = 'on' | 'off';
/** 베타 기본은 off: 후원 = 응원·조기 참여. 정식 출시 결정 때 on. */
export const PAYWALL: Paywall = 'off';

/** 지금 등급에서 잠긴 기능. 체험은 Pro와 같다. */
export const lockedFeatures = (tier: Tier, paywall: Paywall): ProFeature[] =>
  paywall === 'on' && tier === 'free' ? [...PRO_FEATURES] : [];
