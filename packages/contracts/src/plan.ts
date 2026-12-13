// LIC-001·REP-001 · 이용 등급과 오류 보고 동의. GET /api/plan → PlanDto, PUT (PatchPlanDto) → PlanDto.
import * as v from 'valibot';

export const Tier = v.picklist(['free', 'trial', 'pro']);
export const Consent = v.picklist(['unasked', 'granted', 'denied']);
export type Consent = v.InferOutput<typeof Consent>;

export const Paywall = v.picklist(['on', 'off']);

export const PlanDto = v.object({
  tier: Tier,
  /** 체험 중일 때만: 체험이 끝나는 시각(ms). */
  trialEndsAt: v.optional(v.number()),
  /** LIC-001 8: 결제 기간이 끝나 유예 중일 때만: 유예가 끝나는 시각(ms). 화면은 "결제 확인이 필요해요" 배너. */
  graceEndsAt: v.optional(v.number()),
  reportConsent: Consent,
  /** LIC-002: 지금 등급에서 잠긴 Pro 기능(domain PRO_FEATURES). */
  locked: v.array(v.picklist(['multiEngine', 'mcp', 'share'])),
  /** 개발 빌드(서명 공개키 없음)에서만: 개발자 스위치 현재 값. */
  dev: v.optional(v.object({ tier: v.optional(Tier), paywall: Paywall })),
});
export type PlanDto = v.InferOutput<typeof PlanDto>;

/** license: 서명 토큰(확인 실패 400 `license.invalid`). reportConsent: 동의 바꾸기. */
export const PatchPlanDto = v.strictObject({
  license: v.optional(v.pipe(v.string(), v.maxLength(4096))),
  reportConsent: v.optional(v.picklist(['granted', 'denied'])),
  /** LIC-002 개발자 스위치. 판매 빌드는 403 `plan.devOnly`. tier 'auto' = 실제 판정. */
  dev: v.optional(
    v.strictObject({ tier: v.optional(v.picklist(['free', 'trial', 'pro', 'auto'])), paywall: v.optional(Paywall) }),
  ),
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
