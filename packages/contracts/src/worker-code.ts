// HOST-006: Colab 노트북이 내는 일꾼 코드. 방장은 붙여넣기만으로 주소·토큰·세션 끝을 채움.
// 형식: "bw1." + base64url(JSON {u, t, e?}). 노트북(Python)과 같은 형식(SSoT는 이 파일).
import * as v from 'valibot';

export const WORKER_CODE_PREFIX = 'bw1.';

const WorkerCodeBody = v.object({
  u: v.pipe(v.string(), v.regex(/^https?:\/\/\S+$/i), v.maxLength(256)),
  t: v.pipe(v.string(), v.minLength(1), v.maxLength(256)),
  e: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});

export interface WorkerCode {
  readonly url: string;
  readonly token: string;
  readonly endsAt?: number;
}

function b64url(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function unb64url(text: string): string {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeWorkerCode(code: WorkerCode): string {
  const body = { u: code.url, t: code.token, ...(code.endsAt === undefined ? {} : { e: code.endsAt }) };
  return WORKER_CODE_PREFIX + b64url(JSON.stringify(body));
}

/** 붙여넣은 글에서 일꾼 코드를 읽는다. 앞뒤 공백·줄바꿈 허용, 형식이 틀리면 undefined. */
export function parseWorkerCode(raw: string): WorkerCode | undefined {
  const text = raw.trim();
  if (!text.startsWith(WORKER_CODE_PREFIX)) return undefined;
  try {
    const parsed = v.safeParse(WorkerCodeBody, JSON.parse(unb64url(text.slice(WORKER_CODE_PREFIX.length))));
    if (!parsed.success) return undefined;
    const { u, t, e } = parsed.output;
    return { url: u.replace(/\/+$/, ''), token: t, ...(e === undefined ? {} : { endsAt: e }) };
  } catch {
    return undefined;
  }
}
