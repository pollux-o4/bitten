// goal-copy/m1: host → web 오류 계약. 문구는 담지 않는다(문구 정본은 @bitten/ui copy).
export const ERROR_CODES = [
  'asset.notFound',
  'asset.notInTrash',
  'vault.locked',
  'vault.notConfigured',
  'vault.wrongPin',
  'vault.wrongRecovery',
  'vault.tooManyAttempts',
  'space.insufficient',
  'backup.invalid',
  'workflow.pathInvalid',
  'workflow.notFound',
  'workflow.exists',
  'workflow.partial',
  'workflow.unreadable',
  'workflow.changed',
  'run.rejected',
  'input.missing',
  'assist.disabled',
  'assist.linkNotFound',
  'assist.unreachable',
  'assist.image',
  'assist.failed',
  'license.invalid',
  'plan.proRequired',
  'engine.duplicate',
  'engine.duplicateInstance',
  'engine.unreachable',
  'engine.gone',
  'upload.type',
  'plan.devOnly',
  'request.invalid',
  'share.off',
  'share.tooManyJoins',
  'share.inviteExpired',
  'share.inviteUsed',
  'share.sessionEnded',
  'share.memberOnly',
  'share.ownerOnly',
  'share.notAllowed',
  'share.paused',
  'share.notPublished',
  'share.queueFull',
  'share.memberNotFound',
  'share.guestNodeUnavailable',
  'share.passkeyFailed',
  'share.passkeyLimit',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** 오류 응답 본문. message는 로그용 영어, 화면은 code로 문구를 찾는다. */
export interface ErrorBody {
  code: ErrorCode;
  params?: Record<string, string | number>;
  message: string;
}
