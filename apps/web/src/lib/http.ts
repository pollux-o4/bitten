// host HTTP 기본부: 보내기·실패(ApiError)·실패 옵저버. 방장(api)·참여자(share-api) 클라이언트가 같이 쓴다. 엔드포인트는 모른다.
import {
  createSseDecoder,
  ERROR_CODES,
  type ErrorBody,
  type ErrorCode,
  PROTOBUF_TYPE,
  type Wire,
} from '@bitten/contracts';
import { locale, t } from '@bitten/ui';
import * as v from 'valibot';
import { tError } from './errors';

export const url = (path: string) => path; // host = 화면을 보낸 곳(origin)

/** host 실패 응답. message는 화면 문구, status·code는 화면 갈래를 고르는 데 쓴다(code 정본은 contracts). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ErrorCode,
    /** host가 함께 보낸 값(예: 잠금 해제 시각 retryAt). 화면이 남은 시간 같은 것을 직접 그릴 때 쓴다. */
    readonly params?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
  }
}

/** 오류 본문 → ApiError. 코드가 있으면 문구 사전, 없으면 host 메시지, 그것도 없으면 기본값. */
async function failure(res: Response, fallback: string): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as Partial<ErrorBody> & { error?: string; code?: string };
  if (body.code && (ERROR_CODES as readonly string[]).includes(body.code)) {
    const code = body.code as ErrorCode;
    return new ApiError(
      tError({ code, ...(body.params ? { params: body.params } : {}) }),
      res.status,
      code,
      body.params,
    );
  }
  return new ApiError(body.error ?? fallback, res.status);
}

/** 실패를 지켜보는 쪽(옵저버): 진입점이 갈래 전환 같은 앱 전체 반응을 붙인다. api는 화면을 모른다. */
const failureWatchers = new Set<(err: ApiError) => void>();
export const watchFailures = (fn: (err: ApiError) => void): void => void failureWatchers.add(fn);

/** 모든 요청의 한 길: 주소 붙이기 → 보내기 → 실패를 ApiError로(본문은 여기서 한 번 다 읽는다). */
export async function send(
  path: string,
  init: RequestInit = {},
  fallback?: (status: number) => string,
): Promise<Response> {
  // 화면 언어: host가 엔진 번역(노드 이름 등)을 이 언어로 고른다(WF-002 이름).
  const headers = new Headers(init.headers);
  if (!headers.has('accept-language')) headers.set('accept-language', locale());
  const res = await fetch(url(path), { ...init, headers });
  if (!res.ok) {
    const err = await failure(res, fallback?.(res.status) ?? t('error.request.failed', { status: res.status }));
    for (const fn of failureWatchers) fn(err);
    throw err;
  }
  return res;
}

/** 스키마가 없는 응답(인터페이스 DTO)용 JSON 요청. 쿠키 세션(함께 쓰기)도 같은 길로 보낸다. */
export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await send(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** ADR-0028: 그림 바이트가 지나는 본문(protobuf). 받는 쪽 응답은 request·events와 같은 길로 읽는다. */
export const wireInit = <T>(method: string, wire: Wire<T>, dto: T): RequestInit => ({
  method,
  credentials: 'same-origin',
  headers: { 'content-type': PROTOBUF_TYPE },
  body: wire.encode(dto) as BodyInit,
});
export async function requestWire<R, T>(path: string, method: string, wire: Wire<T>, dto: T): Promise<R> {
  return (await (await send(path, wireInit(method, wire, dto))).json()) as R;
}

/** 바이너리 응답(봉인본·그림). 실패 갈래는 request와 같다. */
export async function requestBytes(path: string): Promise<Uint8Array> {
  const res = await send(path, { credentials: 'same-origin' });
  return new Uint8Array(await res.arrayBuffer());
}

/** SSE 응답 → 계약 이벤트(Iterator). 실패 응답은 send가 화면 문구로 던진다. */
export async function* events<S extends v.GenericSchema>(schema: S, path: string, init: RequestInit) {
  const res = await send(path, { headers: { 'content-type': 'application/json' }, ...init });
  if (!res.body) return;
  const decoder = createSseDecoder();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = (payloads: string[]) =>
    payloads.flatMap((p) => {
      const r = v.safeParse(schema, JSON.parse(p));
      return r.success ? [r.output as v.InferOutput<S>] : [];
    });
  for (let r = await reader.read(); !r.done; r = await reader.read()) yield* parse(decoder.push(r.value));
  yield* parse(decoder.end());
}
