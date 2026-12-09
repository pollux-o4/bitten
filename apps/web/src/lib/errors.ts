// goal-copy/m1: host 오류 코드 → 화면 문구. 코드 목록은 contracts, 문구는 ui 사전이 정본이고 여기는 둘을 잇기만 한다.
import type { ErrorBody, ErrorCode } from '@bitten/contracts';
import { type CopyKey, interpolate, ko } from '@bitten/ui';

/** 정적 매핑: 모든 ErrorCode가 빠짐없이 있어야 컴파일된다(동적 키 조합 금지). */
export const errorCopy: Record<ErrorCode, CopyKey> = {
  'asset.notFound': 'error.asset.notFound',
  'asset.notInTrash': 'error.asset.notInTrash',
  'request.invalid': 'error.request.invalid',
  internal: 'error.internal.default',
};

export const tError = (body: Pick<ErrorBody, 'code' | 'params'>): string =>
  interpolate(ko[errorCopy[body.code]], body.params);
