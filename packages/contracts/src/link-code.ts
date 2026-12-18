// SHARE-018: 방 연결 코드. 형식: "bl1." + base64url(JSON {n, f, s, x, e}).
import * as v from 'valibot';
import { b64url, unb64url } from './b64url.ts';
import { LinkEndpointDto } from './link.ts';

export const LINK_CODE_PREFIX = 'bl1.';

const B64_43 = v.pipe(v.string(), v.regex(/^[\w-]+$/), v.length(43));

const LinkCodeBody = v.strictObject({
  n: v.pipe(v.string(), v.minLength(1), v.maxLength(32)),
  f: B64_43,
  s: B64_43,
  x: v.pipe(v.number(), v.integer(), v.minValue(0)),
  e: LinkEndpointDto,
});

export interface LinkCode {
  readonly name: string;
  readonly fingerprint: string;
  readonly secret: string;
  readonly expiresAt: number;
  readonly endpoint: LinkEndpointDto;
}

export function encodeLinkCode(code: LinkCode): string {
  const body = { n: code.name, f: code.fingerprint, s: code.secret, x: code.expiresAt, e: code.endpoint };
  return LINK_CODE_PREFIX + b64url(JSON.stringify(body));
}

export function parseLinkCode(raw: string): LinkCode | undefined {
  const text = raw.trim();
  if (!text.startsWith(LINK_CODE_PREFIX)) return undefined;
  try {
    const parsed = v.safeParse(LinkCodeBody, JSON.parse(unb64url(text.slice(LINK_CODE_PREFIX.length))));
    if (!parsed.success) return undefined;
    const { n, f, s, x, e } = parsed.output;
    return { name: n, fingerprint: f, secret: s, expiresAt: x, endpoint: e };
  } catch {
    return undefined;
  }
}
