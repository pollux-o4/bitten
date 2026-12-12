// goal-copy/m1: host 오류 코드 → 화면 문구. 코드 목록은 contracts, 문구는 ui 사전이 정본이고 여기는 둘을 잇기만 한다.
import type { ErrorBody, ErrorCode } from '@bitten/contracts';
import { type CopyKey, interpolate, ko } from '@bitten/ui';

/** 정적 매핑: 모든 ErrorCode가 빠짐없이 있어야 컴파일된다(동적 키 조합 금지). */
export const errorCopy: Record<ErrorCode, CopyKey> = {
  'asset.notFound': 'error.asset.notFound',
  'asset.notInTrash': 'error.asset.notInTrash',
  'vault.locked': 'error.vault.locked',
  'vault.notConfigured': 'error.vault.notConfigured',
  'vault.wrongPin': 'error.vault.wrongPin',
  'license.invalid': 'error.license.invalid',
  'plan.proRequired': 'error.plan.proRequired',
  'engine.duplicate': 'error.engine.duplicate',
  'engine.duplicateInstance': 'error.engine.duplicateInstance',
  'engine.unreachable': 'error.engine.unreachable',
  'engine.gone': 'error.engine.gone',
  'upload.type': 'error.upload.type',
  'plan.devOnly': 'error.plan.devOnly',
  'assist.disabled': 'assist.error.disabled',
  'assist.linkNotFound': 'assist.error.linkNotFound',
  'assist.unreachable': 'assist.error.unreachable',
  'assist.image': 'assist.error.image',
  'assist.failed': 'assist.error.failed',
  'vault.wrongRecovery': 'error.vault.wrongRecovery',
  'vault.tooManyAttempts': 'error.vault.tooManyAttempts',
  'space.insufficient': 'error.space.insufficient',
  'backup.invalid': 'error.backup.invalid',
  'workflow.pathInvalid': 'error.workflow.pathInvalid',
  'workflow.notFound': 'error.workflow.notFound',
  'workflow.exists': 'error.workflow.exists',
  'workflow.partial': 'error.workflow.partial',
  'workflow.unreadable': 'error.workflow.unreadable',
  'run.rejected': 'error.run.rejected',
  'input.missing': 'error.input.missing',
  'request.invalid': 'error.request.invalid',
  'share.off': 'error.share.off',
  'share.tooManyJoins': 'error.share.tooManyJoins',
  'share.inviteExpired': 'error.share.inviteExpired',
  'share.inviteUsed': 'error.share.inviteUsed',
  'share.sessionEnded': 'error.share.sessionEnded',
  'share.memberOnly': 'error.share.memberOnly',
  'share.ownerOnly': 'error.share.ownerOnly',
  'share.notAllowed': 'error.share.notAllowed',
  'share.paused': 'error.share.paused',
  'share.notPublished': 'error.share.notPublished',
  'share.queueFull': 'error.share.queueFull',
  'share.memberNotFound': 'error.share.memberNotFound',
  'share.guestNodeUnavailable': 'error.share.guestNodeUnavailable',
  internal: 'error.internal.default',
};

export const tError = (body: Pick<ErrorBody, 'code' | 'params'>): string =>
  interpolate(ko[errorCopy[body.code]], body.params);
