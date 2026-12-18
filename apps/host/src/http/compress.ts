// PERF-001: 글 형식 응답 압축. br 우선, 다음 gzip. GET만(POST 응답은 BREACH 계열 위험으로 제외).
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const br = promisify(brotliCompress);
const gz = promisify(gzip);

export type Encoding = 'br' | 'gzip';
const MIN_BYTES = 1024;
const TEXTUAL = /^(text\/|application\/(json|javascript|manifest\+json|xml)|image\/svg\+xml)/;

const accepts = (header: string, enc: Encoding) =>
  header.split(',').some((part) => {
    const [name, ...params] = part.trim().toLowerCase().split(';');
    return name === enc && !params.some((p) => /^\s*q=0(\.0*)?\s*$/.test(p));
  });

export function compressionFor(o: { method: string; acceptEncoding: string | undefined; type: string; size: number }) {
  if (o.method !== 'GET' || !o.acceptEncoding || o.size < MIN_BYTES || !TEXTUAL.test(o.type)) return undefined;
  if (accepts(o.acceptEncoding, 'br')) return 'br';
  if (accepts(o.acceptEncoding, 'gzip')) return 'gzip';
  return undefined;
}

/** 정적 산출물은 한 번 만들고 오래 쓰므로 최고 압축, API는 매 요청이므로 빠른 단계. 스레드 풀에서 돌아 이벤트 루프를 막지 않음. */
export function compress(body: Buffer, enc: Encoding, level: 'static' | 'dynamic'): Promise<Buffer> {
  if (enc === 'gzip') return gz(body, { level: level === 'static' ? 9 : 6 });
  return br(body, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: level === 'static' ? 11 : 4,
      [constants.BROTLI_PARAM_SIZE_HINT]: body.length,
    },
  });
}

export interface Encoded {
  body: Buffer;
  headers: Record<string, string>;
}
export async function encodeBody(
  req: { method?: string | undefined; headers: { 'accept-encoding'?: string | undefined } },
  type: string,
  body: Buffer,
  level: 'static' | 'dynamic',
  cached?: (enc: Encoding) => Promise<Buffer>,
): Promise<Encoded> {
  const vary: Record<string, string> =
    TEXTUAL.test(type) && body.length >= MIN_BYTES ? { vary: 'accept-encoding' } : {};
  const enc = compressionFor({
    method: req.method ?? 'GET',
    acceptEncoding: req.headers['accept-encoding'],
    type,
    size: body.length,
  });
  if (!enc) return { body, headers: vary };
  return {
    body: await (cached ? cached(enc) : compress(body, enc, level)),
    headers: { ...vary, 'content-encoding': enc },
  };
}
