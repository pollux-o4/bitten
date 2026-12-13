// SHARE-005 방 계정(브라우저 쪽): 비밀번호 → 인증값, 복구 비밀번호 → 데이터 키 감싸기. 비밀번호·복구 비밀번호 평문은 기기 밖으로 보내지 않는다.
import { type AccountDto, accountKeys, type MemberSigninResultDto } from '@bitten/contracts';
import { memberApi } from './share-api';

const SALT_BYTES = 16;
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));

/** 6: 새 데이터 키(쓰임·기기 보관은 봉인 SHARE-008)를 복구 비밀번호에서 나눈 감싸기 키로 AES-256-GCM 감싼다(iv ‖ 암호문). */
async function wrapNewKey(recovery: string, wrapSalt: BufferSource): Promise<string> {
  const { wrap } = await accountKeys(recovery, wrapSalt);
  const key = await crypto.subtle.importKey('raw', new Uint8Array(wrap), 'AES-GCM', false, ['encrypt']);
  const iv = random(12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, random(32)));
  return b64url(new Uint8Array([...iv, ...sealed]));
}

/** 1·2·5·6: 만들기 본문. 솔트 2개는 기기가 정하고, host에는 인증값·솔트·감싼 키만 간다. */
export async function accountBody(password: string, recovery: string): Promise<AccountDto> {
  const authSalt = random(SALT_BYTES);
  const wrapSalt = random(SALT_BYTES);
  const [{ auth }, wrappedKey] = await Promise.all([accountKeys(password, authSalt), wrapNewKey(recovery, wrapSalt)]);
  return { auth, authSalt: b64url(authSalt), wrapSalt: b64url(wrapSalt), wrappedKey, acknowledged: true };
}

/** 7: 닉네임으로 솔트를 받아 같은 길로 인증값을 만들어 보낸다. */
export async function signInWithPassword(name: string, password: string): Promise<MemberSigninResultDto> {
  const { authSalt } = await memberApi.salts(name);
  const { auth } = await accountKeys(password, fromB64url(authSalt));
  return memberApi.signin(name, auth);
}

/** 8: 잠금 해제까지 남은 분(올림, 최소 1). */
export const minutesLeft = (retryAt: number, now: number): number => Math.max(1, Math.ceil((retryAt - now) / 60_000));
