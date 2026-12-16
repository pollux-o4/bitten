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

export const url = (path: string) => path;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ErrorCode,
    readonly params?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
  }
}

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

const failureWatchers = new Set<(err: ApiError) => void>();
export const watchFailures = (fn: (err: ApiError) => void): void => void failureWatchers.add(fn);

export async function send(
  path: string,
  init: RequestInit = {},
  fallback?: (status: number) => string,
): Promise<Response> {
  // WF-002: host가 엔진 번역 언어를 고른다.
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

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await send(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// ADR-0028
export const wireInit = <T>(method: string, wire: Wire<T>, dto: T): RequestInit => ({
  method,
  credentials: 'same-origin',
  headers: { 'content-type': PROTOBUF_TYPE },
  body: wire.encode(dto) as BodyInit,
});
export async function requestWire<R, T>(path: string, method: string, wire: Wire<T>, dto: T): Promise<R> {
  return (await (await send(path, wireInit(method, wire, dto))).json()) as R;
}

export async function requestBytes(path: string): Promise<Uint8Array> {
  const res = await send(path, { credentials: 'same-origin' });
  return new Uint8Array(await res.arrayBuffer());
}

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
