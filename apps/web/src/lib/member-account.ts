// SHARE-005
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

// SHARE-008 5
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

async function authFor(name: string, password: string): Promise<string> {
  const { authSalt } = await memberApi.salts(name);
  return (await accountKeys(password, fromB64url(authSalt))).auth;
}
export async function signInWithPassword(name: string, password: string): Promise<MemberSigninResultDto> {
  const result = await memberApi.signin(name, await authFor(name, password));
  await deviceKey.signedIn(result);
  return result;
}

// SHARE-007 3·5
export type LeaveChoice = Pick<MemberLeaveDto, 'keepOutcomes' | 'keepShared'>;
// SHARE-007 1
export async function leaveWithPassword(name: string, password: string, choice: LeaveChoice): Promise<void> {
  await memberApi.leave({ auth: await authFor(name, password), ...choice });
}

export const minutesLeft = (retryAt: number, now: number): number => Math.max(1, Math.ceil((retryAt - now) / 60_000));
