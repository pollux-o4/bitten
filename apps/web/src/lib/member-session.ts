// SHARE-001 참여자 화면 갈래(순수). 사례 정본은 features/SHARE-001.feature, 오류 갈래는 contracts 오류 코드가 정본.

import type { ErrorCode } from '@bitten/contracts';
import { ApiError } from './http';
import { inviteCode, WELCOME_HASH } from './share-api';

export type MemberPhase = 'loading' | 'welcome' | 'invite' | 'signin' | 'expired' | 'offline' | 'in';
/** 화면이 그리는 칸. 갈래마다 하나(정본 표 SCREEN): 계정 입력 · 막힌 갈래(환영·만료·꺼짐) · 앱 · 없음(불러오는 중). */
export type MemberScreen = 'none' | 'account' | 'gate' | 'app';
const SCREEN: Record<MemberPhase, MemberScreen> = {
  loading: 'none',
  welcome: 'gate',
  invite: 'account',
  signin: 'account',
  expired: 'gate',
  offline: 'gate',
  in: 'app',
};
export const screenOf = (phase: MemberPhase): MemberScreen => SCREEN[phase];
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
const onForm = (phase: MemberPhase) => SCREEN[phase] === 'account';

/** 세션이 없다는 답(로그인 안 된 tailnet 사람). 참여자 화면에선 로그인, 방장 화면에선 참여자 화면으로 다시 열기. */
const NO_SESSION: ErrorCode = 'share.ownerOnly';
const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : undefined);
/** 세션은 있는데 방장 것을 물었다는 답: 다른 주소(포트)에서 들어와 이 기기 기억만 없는 참여자. */
const MEMBER_SESSION: ErrorCode = 'share.notAllowed';
/** 방장 화면이 받은 오류 → 다시 열 참여자 화면(환영 · 참여자 앱). 그대로 둘 오류면 undefined. */
export function reopenAsMember(err: unknown): 'welcome' | 'member' | undefined {
  const code = codeOf(err);
  if (code === NO_SESSION) return 'welcome';
  if (code === MEMBER_SESSION) return 'member';
  return undefined;
}

/** 초대 코드 → 만들기, 들어온 적 있음 → 들어가기, 처음 온 사람 → 환영(4a), 그 밖(쓰던 링크가 사라짐) → 만료. */
export function startPhase(hash: string, joined: boolean): MemberPhase {
  if (inviteCode(hash)) return 'invite';
  if (joined) return 'loading';
  return hash === WELCOME_HASH ? 'welcome' : 'expired';
}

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
