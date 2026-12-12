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
