// SHARE-005 방 계정(브라우저 쪽): 비밀번호 → 인증값, 복구 비밀번호 → 봉인 개인키 감싸기. 비밀번호·복구 비밀번호 평문은 기기 밖으로 보내지 않는다.
import {
  type AccountDto,
  accountKeys,
  type MemberLeaveDto,
  type MemberSigninResultDto,
  type SealKeyDto,
} from '@bitten/contracts';
import { b64url, fromB64url } from './bytes';
import { deviceKey } from './member-keys';
import { newSealPair, wrapPrivate } from './member-seal';
import { memberApi } from './share-api';

const SALT_BYTES = 16;
const random = (n: number) => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));

/** 참여 본문: 계정(1·2·5·6)과 봉인 공개키(SHARE-008 5). 개인키는 이 기기에 두고, host에는 감싼 사본만 간다. */
export async function accountBody(
  password: string,
  recovery: string,
): Promise<{ account: AccountDto; sealKey: SealKeyDto }> {
  const authSalt = random(SALT_BYTES);
  const wrapSalt = random(SALT_BYTES);
  const [{ auth }, { wrap }, pair] = await Promise.all([
    accountKeys(password, authSalt),
    accountKeys(recovery, wrapSalt),
    newSealPair(),
  ]);
  const wrappedKey = b64url(await wrapPrivate(pair.privateKey, wrap));
  await deviceKey.keep(pair.privateKey, { wrapSalt: b64url(wrapSalt), wrappedKey });
  return {
    account: { auth, authSalt: b64url(authSalt), wrapSalt: b64url(wrapSalt), wrappedKey, acknowledged: true },
    sealKey: pair.publicKey,
  };
}

/** 7: 닉네임으로 솔트를 받아 같은 길로 인증값을 만든다(로그인·나가기 재확인 공통). */
async function authFor(name: string, password: string): Promise<string> {
  const { authSalt } = await memberApi.salts(name);
  return (await accountKeys(password, fromB64url(authSalt))).auth;
}
/** 감싼 개인키는 이 기기에 이 계정 열쇠가 없을 때만 들고 있는다(9). */
export async function signInWithPassword(name: string, password: string): Promise<MemberSigninResultDto> {
  const result = await memberApi.signin(name, await authFor(name, password));
  await deviceKey.signedIn(result);
  return result;
}

/** SHARE-007 3·5: 나가기 선택(기본은 모두 지움). */
export type LeaveChoice = Pick<MemberLeaveDto, 'keepOutcomes' | 'keepShared'>;
/** SHARE-007 1: 비밀번호를 한 번 더 받아 인증값으로만 보낸다. */
export async function leaveWithPassword(name: string, password: string, choice: LeaveChoice): Promise<void> {
  await memberApi.leave({ auth: await authFor(name, password), ...choice });
}

/** 8: 잠금 해제까지 남은 분(올림, 최소 1). */
export const minutesLeft = (retryAt: number, now: number): number => Math.max(1, Math.ceil((retryAt - now) / 60_000));
