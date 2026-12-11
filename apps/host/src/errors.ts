import type { ErrorCode } from '@bitten/contracts';

export class HttpError extends Error {
  readonly status: number;
  /** goal-copy/m1: 화면 문구를 고를 코드. 없으면 web이 상태 코드로 일반 문구를 쓴다. */
  readonly code: ErrorCode | undefined;
  constructor(status: number, message: string, code?: ErrorCode) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
