// SHARE-001

import type { ErrorCode } from '@bitten/contracts';
import { ApiError } from './http';
import { inviteCode, WELCOME_HASH } from './share-api';

export type MemberPhase = 'loading' | 'welcome' | 'invite' | 'signin' | 'expired' | 'offline' | 'in';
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
export interface MemberStep {
  phase: MemberPhase;
  forget?: boolean;
  notice?: NoticeKey;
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

const REINVITE: ReadonlySet<ErrorCode> = new Set([
  'share.inviteExpired',
  'share.inviteUsed',
  'share.sessionEnded',
  'share.memberOnly',
]);
const NOTICE: Partial<Record<ErrorCode, NoticeKey>> = {
  'share.queueFull': 'share.mine.queueFull',
  'share.paused': 'error.share.paused',
  'share.notPublished': 'error.share.notPublished',
  'share.signinFailed': 'error.share.signinFailed',
  'share.signinLocked': 'error.share.signinLocked',
  'share.nameTaken': 'error.share.nameTaken',
};
const FORM: ReadonlySet<ErrorCode> = new Set(['share.signinFailed', 'share.signinLocked', 'share.nameTaken']);
const onForm = (phase: MemberPhase) => SCREEN[phase] === 'account';

/** 로그인 안 된 tailnet 사용자. */
const NO_SESSION: ErrorCode = 'share.ownerOnly';
const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : undefined);
/** 다른 주소(포트)에서 들어와 이 기기 기억만 없는 참여자. */
const MEMBER_SESSION: ErrorCode = 'share.notAllowed';
export function reopenAsMember(err: unknown): 'welcome' | 'member' | undefined {
  const code = codeOf(err);
  if (code === NO_SESSION) return 'welcome';
  if (code === MEMBER_SESSION) return 'member';
  return undefined;
}

export function startPhase(hash: string, joined: boolean): MemberPhase {
  if (inviteCode(hash)) return 'invite';
  if (joined) return 'loading';
  return hash === WELCOME_HASH ? 'welcome' : 'expired';
}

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

const RUN_INLINE: ReadonlySet<ErrorCode> = new Set(['request.invalid', 'run.rejected', 'workflow.notFound']);
export const inlineRunError = (err: unknown): string | undefined =>
  err instanceof ApiError && err.code && RUN_INLINE.has(err.code) ? err.message : undefined;
