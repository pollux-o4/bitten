// goal-gallery/m3 · GAL-003: 비밀 폴더. PIN 4자리로 열고, 복구 비밀번호 6자리로 PIN을 다시 정한다.
import * as v from 'valibot';

const Digits = (n: number) => v.pipe(v.string(), v.regex(new RegExp(`^\\d{${n}}$`)));
export const Pin = Digits(4);
export const RecoveryCode = Digits(6);

/** GET /api/vault → 설정 여부·이 세션의 잠금 상태·다시 시도할 수 있는 시각(시도 제한 중이면). */
export const VaultStatusDto = v.object({
  configured: v.boolean(),
  unlocked: v.boolean(),
  retryAt: v.optional(v.number()),
});
export type VaultStatusDto = v.InferOutput<typeof VaultStatusDto>;

/** POST /api/vault/pin. acknowledged: "둘 다 잊으면 복구 불가" 경고 확인(없으면 400). */
export const VaultSetupDto = v.object({ pin: Pin, recovery: RecoveryCode, acknowledged: v.literal(true) });
export type VaultSetupDto = v.InferInput<typeof VaultSetupDto>;
/** POST /api/vault/sessions → 204 + HttpOnly 세션 쿠키. POST /api/vault/session-ends → 204. */
export const VaultUnlockDto = v.object({ pin: Pin });
export type VaultUnlockDto = v.InferInput<typeof VaultUnlockDto>;
/** POST /api/vault/pin-resets: 복구 비밀번호로 새 PIN. POST /api/vault/recovery-checks: 맞는지만 확인(→ {ok}). */
export const VaultResetPinDto = v.object({ recovery: RecoveryCode, pin: Pin });
export type VaultResetPinDto = v.InferInput<typeof VaultResetPinDto>;
export const VaultCheckRecoveryDto = v.object({ recovery: RecoveryCode });
export type VaultCheckRecoveryDto = v.InferInput<typeof VaultCheckRecoveryDto>;
