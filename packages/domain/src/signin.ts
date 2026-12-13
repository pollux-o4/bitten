// SHARE-005 8: 계정 로그인 잠금 규칙(순수). 5회째 실패부터 1·2·4…분, 최대 15분. 시각은 호출 쪽이 준다.

const MINUTE = 60_000;
/** 대기 없이 틀려도 되는 횟수. 이 횟수를 넘긴 실패(5회째)부터 기다린다. */
export const SIGNIN_FREE_FAILURES = 4;
export const SIGNIN_WAIT_MAX_MS = 15 * MINUTE;

/** 계정별 연속 실패. 저장소에 두어 재시작해도 유지한다. */
export interface SigninState {
  readonly failures: number;
  readonly retryAt?: number;
}
export const SIGNIN_FRESH: SigninState = { failures: 0 };

/** n번째 연속 실패 뒤 기다릴 시간. O(1). */
export function signinWaitMs(failures: number): number {
  const over = failures - SIGNIN_FREE_FAILURES;
  if (over <= 0) return 0;
  return Math.min(MINUTE * 2 ** Math.min(over - 1, 30), SIGNIN_WAIT_MAX_MS);
}

/** 지금 시도해도 되는가. 대기 중이면 풀리는 시각. */
export const signinBlockedUntil = (s: SigninState, now: number): number | undefined =>
  s.retryAt !== undefined && now < s.retryAt ? s.retryAt : undefined;

/** 시도 결과를 반영한 다음 상태. 성공하면 처음으로 돌아간다. */
export function afterSignin(s: SigninState, ok: boolean, now: number): SigninState {
  if (ok) return SIGNIN_FRESH;
  const failures = s.failures + 1;
  const wait = signinWaitMs(failures);
  return wait ? { failures, retryAt: now + wait } : { failures };
}
