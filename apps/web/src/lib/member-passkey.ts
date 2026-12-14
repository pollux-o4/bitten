// SHARE-004: 방 안 패스키(브라우저 쪽). 기기 확인 창은 WebAuthn 라이브러리, 판정은 host.
import { API, type MemberMeDto } from '@bitten/contracts';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { request } from './http';

type Options = { challenge: string };

/** 이 브라우저가 패스키를 쓸 수 있는가(없으면 단추를 숨긴다). */
export const passkeySupported = (): boolean => typeof window !== 'undefined' && 'PublicKeyCredential' in window;

/** 1: 지금 세션의 참여자에게 이 기기 패스키를 더한다. */
export async function addPasskey(): Promise<void> {
  const options = await request<Options>(API.memberPasskeyChallenges, 'POST');
  const response = await startRegistration({ optionsJSON: options as never });
  await request<{ id: string }>(API.memberPasskeys, 'POST', { challenge: options.challenge, response });
}

/** 3: 세션 없는 새 기기 → 같은 참여자의 세션(쿠키는 host가 준다). */
export async function signInWithPasskey(): Promise<MemberMeDto> {
  const options = await request<Options>(API.memberSessionChallenges, 'POST');
  const response = await startAuthentication({ optionsJSON: options as never });
  return request<MemberMeDto>(API.memberSessions, 'POST', { challenge: options.challenge, response });
}
