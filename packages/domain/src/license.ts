// LIC-001 4~6: 이용 등급 판정. 시각은 모두 ms, 네트워크·시계 접근 없이 값만 받는다.

export const TRIAL_MS = 14 * 24 * 60 * 60 * 1000;
export type Tier = 'free' | 'trial' | 'pro';
export interface LicenseTerm {
  readonly expiresAt?: number | undefined;
}
export interface TierInput {
  readonly license?: LicenseTerm | undefined;
  readonly firstImageAt?: number | undefined;
  readonly now: number;
}

/** pro > trial > free. 체험 시작보다 이른 now(시계 되돌림)는 체험 끝으로 본다. */
export function tierOf({ license, firstImageAt, now }: TierInput): Tier {
  if (license && (license.expiresAt === undefined || now < license.expiresAt)) return 'pro';
  if (firstImageAt === undefined || now < firstImageAt) return 'free';
  return now - firstImageAt < TRIAL_MS ? 'trial' : 'free';
}

// LIC-002: Pro 기능 잠금. 잠글 기능 목록의 정본은 여기 한 곳.
export const PRO_FEATURES = ['multiEngine', 'mcp'] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];
export type Paywall = 'on' | 'off';
/** 베타 기본은 off: 후원 = 응원·조기 참여(docs/research/pro-paywall-draft 추천안). 정식 출시 결정 때 on. */
export const PAYWALL: Paywall = 'off';

/** 지금 등급에서 잠긴 기능. 체험은 Pro와 같다. */
export const lockedFeatures = (tier: Tier, paywall: Paywall): ProFeature[] =>
  paywall === 'on' && tier === 'free' ? [...PRO_FEATURES] : [];
