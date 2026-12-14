// SHARE-001 참여자 화면 갈래(순수). 사례 정본은 features/SHARE-001.feature, 오류 갈래는 contracts 오류 코드가 정본.

import type { ErrorCode } from '@bitten/contracts';
import { ApiError } from './http';
import { inviteCode } from './share-api';

export type MemberPhase = 'loading' | 'invite' | 'signin' | 'expired' | 'offline' | 'in';
/** 한 번의 전이 결과: 다음 화면 · 들어온 기억을 지울지 · 화면을 바꾸지 않고 띄울 알림. */
export interface MemberStep {
  phase: MemberPhase;
  forget?: boolean;
  notice?: NoticeKey;
  /** 로그인 잠금이 풀리는 시각(ms, SHARE-005 8). 있으면 화면이 남은 시간을 보인다. */
  retryAt?: number;
}

type NoticeKey =
  | 'share.mine.queueFull'
  | 'error.share.paused'
  | 'error.share.notPublished'
  | 'error.share.passkeyFailed'
  | 'error.share.signinFailed'
  | 'error.share.signinLocked'
  | 'error.share.nameTaken'
  | 'share.leave.done';

/** 다시 초대받아야 하는 코드. */
const REINVITE: ReadonlySet<ErrorCode> = new Set([
  'share.inviteExpired',
  'share.inviteUsed',
  'share.sessionEnded',
  'share.memberOnly',
]);
/** 화면은 그대로 두고 알리기만 하는 코드 → 문구. */
const NOTICE: Partial<Record<ErrorCode, NoticeKey>> = {
  'share.queueFull': 'share.mine.queueFull',
  'share.paused': 'error.share.paused',
  'share.notPublished': 'error.share.notPublished',
  'share.signinFailed': 'error.share.signinFailed',
  'share.signinLocked': 'error.share.signinLocked',
  'share.nameTaken': 'error.share.nameTaken',
};
/** 입력 화면(계정 만들기·로그인)에서 그 자리에 알리는 코드: 다시 고쳐 쓰면 되는 일이다. */
const FORM: ReadonlySet<ErrorCode> = new Set(['share.signinFailed', 'share.signinLocked', 'share.nameTaken']);
const onForm = (phase: MemberPhase) => phase === 'invite' || phase === 'signin';

/** 세션이 없다는 답(로그인 안 된 tailnet 사람). 참여자 화면에선 로그인, 방장 화면에선 참여자 화면으로 다시 열기. */
const NO_SESSION: ErrorCode = 'share.ownerOnly';
const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : undefined);
export const reopenAsMember = (err: unknown): boolean => codeOf(err) === NO_SESSION;

export const startPhase = (hash: string, joined: boolean): MemberPhase =>
  inviteCode(hash) ? 'invite' : joined ? 'loading' : 'expired';

/** 오류 → 다음 화면. 코드가 정하고, 코드 없는 실패(네트워크·꺼진 PC)는 오프라인. */
export function afterError(phase: MemberPhase, err: unknown): MemberStep {
  const code = codeOf(err);
  if (code && REINVITE.has(code)) return { phase: 'expired', forget: true };
  if (code === NO_SESSION) return { phase: 'signin' };
  const notice = code && NOTICE[code];
  if (notice && (phase === 'in' || (FORM.has(code) && onForm(phase)))) {
    const retryAt = Number((err as ApiError).params?.retryAt);
    return { phase, notice, ...(Number.isFinite(retryAt) ? { retryAt } : {}) };
  }
  return { phase: 'offline' };
}

/** 만들기 실패 중 그 자리에서 알리는 것(방장 실행 오류와 같은 문구 = ApiError.message). 꺼진 PC·네트워크·세션 끝은 화면 갈래(afterError). */
const RUN_INLINE: ReadonlySet<ErrorCode> = new Set(['request.invalid', 'run.rejected', 'workflow.notFound']);
export const inlineRunError = (err: unknown): string | undefined =>
  err instanceof ApiError && err.code && RUN_INLINE.has(err.code) ? err.message : undefined;
