// SHARE-004: PasskeyCrypto의 진짜 어댑터(WebAuthn 서명 검증). 판정 규칙은 member-passkey.ts에 있다.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type { PasskeyCrypto } from './member-passkey.ts';

const bytes = (b64url: string) => new Uint8Array(Buffer.from(b64url, 'base64url'));
/** 라이브러리는 형식이 틀린 응답에 던진다. 이유는 밖으로 내지 않고 실패(undefined)로 바꾼다. */
const quiet = async <T>(fn: () => Promise<T>): Promise<T | undefined> => fn().catch(() => undefined);

export const webauthn: PasskeyCrypto = {
  registerOptions: ({ challenge, rpID, user, exclude }) =>
    generateRegistrationOptions({
      rpName: 'bitten',
      rpID,
      userName: user.name,
      userID: new TextEncoder().encode(user.id),
      challenge: bytes(challenge),
      excludeCredentials: exclude.map((id) => ({ id })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    }),
  loginOptions: ({ challenge, rpID }) =>
    generateAuthenticationOptions({ rpID, challenge: bytes(challenge), userVerification: 'preferred' }),
  verifyRegister: ({ response, challenge, origin, rpID }) =>
    quiet(async () => {
      const r = await verifyRegistrationResponse({
        response: response as never,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
      });
      const c = r.registrationInfo?.credential;
      return r.verified && c
        ? { id: c.id, publicKey: Buffer.from(c.publicKey).toString('base64url'), counter: c.counter }
        : undefined;
    }),
  verifyLogin: ({ response, challenge, origin, rpID, credential }) =>
    quiet(async () => {
      const r = await verifyAuthenticationResponse({
        response: response as never,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: { id: credential.id, publicKey: bytes(credential.publicKey), counter: credential.counter },
      });
      return r.verified ? { counter: r.authenticationInfo.newCounter } : undefined;
    }),
};
