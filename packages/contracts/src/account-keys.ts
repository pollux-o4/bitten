// SHARE-005 5·6: 비밀값(PIN·복구 비밀번호) + 솔트 → 인증값(host로 보냄)·감싸기 키(기기에만). 브라우저와 host가 같은 WebCrypto 코드를 쓴다.
// 인증값과 감싸기 키는 같은 늘린 비밀에서 HKDF info만 달리해 나누므로, 인증값으로 감싸기 키를 거꾸로 구할 수 없다.

const ITERATIONS = 600_000;
const enc = new TextEncoder();

export interface AccountKeys {
  /** host로 보내는 인증값(base64url). host는 이 값의 해시만 저장한다. */
  readonly auth: string;
  /** 봉인 개인키를 감싸는 AES-256 키 원본. 기기 밖으로 보내지 않는다. */
  readonly wrap: Uint8Array;
}

async function expand(base: CryptoKey, info: string): Promise<Uint8Array> {
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc.encode(info) },
    base,
    256,
  );
  return new Uint8Array(bits);
}

export async function accountKeys(password: string, salt: BufferSource, iterations = ITERATIONS): Promise<AccountKeys> {
  const pw = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const stretched = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, pw, 256);
  const base = await crypto.subtle.importKey('raw', stretched, 'HKDF', false, ['deriveBits']);
  const [auth, wrap] = await Promise.all([expand(base, 'bitten-auth-v1'), expand(base, 'bitten-wrap-v1')]);
  return {
    auth: btoa(String.fromCharCode(...auth))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, ''),
    wrap,
  };
}

/** SHARE-005 2: 기기가 만드는 복구 비밀번호(영문·숫자 20자, 무작위). 치우침 없게 62의 배수 밖 바이트는 버린다. */
const RECOVERY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newRecoveryPassword(length = 20): string {
  let out = '';
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < 248 && out.length < length) out += RECOVERY_CHARS[b % 62];
    }
  }
  return out;
}
