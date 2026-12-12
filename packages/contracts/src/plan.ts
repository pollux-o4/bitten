// LIC-001·REP-001 · 이용 등급과 오류 보고 동의. GET /api/plan → PlanDto, PUT (PatchPlanDto) → PlanDto.
import * as v from 'valibot';

export const Tier = v.picklist(['free', 'trial', 'pro']);
export const Consent = v.picklist(['unasked', 'granted', 'denied']);
export type Consent = v.InferOutput<typeof Consent>;

export const PlanDto = v.object({
  tier: Tier,
  /** 체험 중일 때만: 체험이 끝나는 시각(ms). */
  trialEndsAt: v.optional(v.number()),
  reportConsent: Consent,
});
export type PlanDto = v.InferOutput<typeof PlanDto>;

/** license: 서명 토큰(확인 실패 400 `license.invalid`). reportConsent: 동의 바꾸기. */
export const PatchPlanDto = v.strictObject({
  license: v.optional(v.pipe(v.string(), v.maxLength(4096))),
  reportConsent: v.optional(v.picklist(['granted', 'denied'])),
});
export type PatchPlanDto = v.InferOutput<typeof PatchPlanDto>;

/** LIC-001 3 · ISS-001 5: 서명 토큰 본문. 발급 봇과 host가 같은 스키마를 쓴다(ms 시각). */
export const LicenseBody = v.strictObject({
  plan: v.literal('pro'),
  holder: v.pipe(v.string(), v.minLength(1)),
  issuedAt: v.number(),
  expiresAt: v.optional(v.number()),
});
export type LicenseBody = v.InferOutput<typeof LicenseBody>;
