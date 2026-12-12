// REP-001: 동의 기반 오류 보고. 동의 전 오류는 버린다(쌓지 않음) — 나중에 동의해도 과거 오류는 나가지 않는다.

export type Consent = 'unasked' | 'granted' | 'denied';
export interface ErrorReport {
  readonly code: string;
  readonly version: string;
  readonly at: number;
}
export interface ReporterDeps {
  readonly consent: () => Consent;
  readonly send: (report: ErrorReport) => Promise<void>;
  readonly version: string;
  readonly now?: () => number;
}

/** 어떤 오류 객체를 받든 code만 꺼내 보낸다(메시지·프롬프트·경로는 복사하지 않는다). */
export function createErrorReporter({ consent, send, version, now = Date.now }: ReporterDeps) {
  const sent = new Set<string>();
  return async ({ code }: { readonly code: string }): Promise<void> => {
    if (consent() !== 'granted' || sent.has(code)) return;
    sent.add(code);
    await send({ code, version, at: now() }).catch(() => {});
  };
}
