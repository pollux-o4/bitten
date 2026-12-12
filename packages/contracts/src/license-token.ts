// LIC-001 1~3 · ISS-001 5: 라이선스 토큰 코덱. 형식 `base64url(JSON 본문).base64url(Ed25519 서명)`의 유일한 정본.
// 발급 서버(서명)와 host(확인)가 함께 쓴다. node:crypto 의존이라 web 번들과 섞이지 않게 하위 경로로만 내보낸다.
import { createPrivateKey, createPublicKey, type KeyObject, sign, verify } from 'node:crypto';
import * as v from 'valibot';
import { LicenseBody } from './plan.ts';

export type LicenseCheck = { ok: LicenseBody } | { rejected: 'format' | 'signature' | 'payload' };

const B64URL = /^[A-Za-z0-9_-]+$/;

/** .env 한 줄 보관을 위해 PEM 또는 base64 DER(개인키 pkcs8 · 공개키 spki)를 받는다. */
function readKey(text: string, kind: 'private' | 'public'): KeyObject {
  const pem = text.includes('BEGIN');
  const der = Buffer.from(text, 'base64');
  if (kind === 'private')
    return pem ? createPrivateKey(text) : createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  return pem ? createPublicKey(text) : createPublicKey({ key: der, format: 'der', type: 'spki' });
}

/** 개인키를 한 번 읽어 두고 본문마다 서명한다. */
export function createLicenseSigner(privateKey: string): (body: LicenseBody) => string {
  const key = readKey(privateKey, 'private');
  return (body) => {
    const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
    return `${encoded}.${sign(null, Buffer.from(encoded), key).toString('base64url')}`;
  };
}

/** 공개키를 한 번 읽어 두고 토큰마다 확인한다. 네트워크를 부르지 않는다. */
export function createLicenseVerifier(publicKey: string): (token: string) => LicenseCheck {
  const key = readKey(publicKey, 'public');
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
