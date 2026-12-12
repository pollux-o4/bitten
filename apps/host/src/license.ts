// LIC-001 1~3: 서명 토큰 오프라인 확인. 내장 공개키(Ed25519)만 쓰고 네트워크를 부르지 않는다.
import { createPublicKey, type KeyObject, verify } from 'node:crypto';
import * as v from 'valibot';

const LicenseBody = v.strictObject({
  plan: v.literal('pro'),
  holder: v.pipe(v.string(), v.minLength(1)),
  issuedAt: v.number(),
  expiresAt: v.optional(v.number()),
});
type License = v.InferOutput<typeof LicenseBody>;
export type LicenseCheck = { ok: License } | { rejected: 'format' | 'signature' | 'payload' };

const B64URL = /^[A-Za-z0-9_-]+$/;

/** 공개키를 한 번 읽어 두고 토큰마다 확인한다. */
export function createLicenseVerifier(publicKeyPem: string): (token: string) => LicenseCheck {
  const key: KeyObject = createPublicKey(publicKeyPem);
  return (token) => {
    const [body, sig, ...rest] = token.trim().split('.');
    if (!body || !sig || rest.length || !B64URL.test(body) || !B64URL.test(sig)) return { rejected: 'format' };
    if (!verify(null, Buffer.from(body), key, Buffer.from(sig, 'base64url'))) return { rejected: 'signature' };
    let json: unknown;
    try {
      json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
      return { rejected: 'payload' };
    }
    const parsed = v.safeParse(LicenseBody, json);
    return parsed.success ? { ok: parsed.output } : { rejected: 'payload' };
  };
}
