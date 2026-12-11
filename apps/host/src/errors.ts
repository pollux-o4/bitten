import type { ErrorCode } from '@bitten/contracts';

export class HttpError extends Error {
  readonly status: number;
  /** goal-copy/m1: 화면 문구를 고를 코드. 없으면 web이 상태 코드로 일반 문구를 쓴다. */
  readonly code: ErrorCode | undefined;
  /** 문구에 끼울 값(문구 사전의 `{이름}`). */
  readonly params: Record<string, string> | undefined;
  constructor(status: number, message: string, code?: ErrorCode, params?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.params = params;
  }
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
