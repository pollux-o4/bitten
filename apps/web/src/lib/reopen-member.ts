// SHARE-001: 방장 화면이 참여자에게 열렸을 때 참여자 화면으로 다시 여는 판정.
import type { ErrorCode } from '@bitten/contracts';
import { ApiError } from './http';

const NO_SESSION: ErrorCode = 'share.ownerOnly';
const MEMBER_SESSION: ErrorCode = 'share.notAllowed';
const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : undefined);

export function reopenAsMember(err: unknown): 'welcome' | 'member' | undefined {
  const code = codeOf(err);
  if (code === NO_SESSION) return 'welcome';
  if (code === MEMBER_SESSION) return 'member';
  return undefined;
}
