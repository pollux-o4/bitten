// SHARE-005 · ADR-0026

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { AccountDto, MemberSaltsResultDto, PasswordSigninDto } from '@bitten/contracts';
import { afterSignin, SIGNIN_FRESH, type SigninState, signinBlockedUntil } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { AccountRecord, AuditRecord, MemberRecord } from './share-records.ts';

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const hashAuth = (auth: string, salt: string) => scryptSync(auth, Buffer.from(salt, 'base64url'), 32, SCRYPT);
/** 없는 닉네임에도 같은 일을 시켜 응답 시간으로 존재가 드러나지 않게 한다. */
const DECOY: AccountRecord = {
  authHash: '',
  hashSalt: 'AAAAAAAAAAAAAAAAAAAAAA',
  authSalt: '',
  wrapSalt: '',
  wrappedKey: '',
};

export function accountRecord({ auth, authSalt, wrapSalt, wrappedKey }: AccountDto): AccountRecord {
  const hashSalt = randomBytes(16).toString('base64url');
  return { authHash: hashAuth(auth, hashSalt).toString('base64url'), hashSalt, authSalt, wrapSalt, wrappedKey };
}

const matches = (a: AccountRecord, auth: string) => {
  const got = hashAuth(auth, a.hashSalt);
  const want = Buffer.from(a.authHash, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want);
};

const failed = () => new HttpError(401, 'signin failed', 'share.signinFailed');
const locked = (retryAt: number) =>
  new HttpError(429, 'signin locked', 'share.signinLocked', { retryAt: String(retryAt) });

interface Deps {
  now: () => number;
  share: AccountPolicy;
}

/** 계정 확인에 필요한 참여자 정책 기능만(ISP). share.ts가 이 모양을 채우고, 이 파일은 share.ts를 모른다(순환 없음). */
interface AccountPolicy {
  gate(origin: string): Promise<void>;
  accountOf(name: string): (MemberRecord & { account: AccountRecord }) | undefined;
  saltKey(): string;
  saveSignin(memberId: string, signin: SigninState): void;
  openSession(memberId: string): { member: MemberRecord; session: string };
  note(kind: AuditRecord['kind'], member?: string, ref?: string): void;
}

export type MemberAccounts = ReturnType<typeof createMemberAccounts>;

export function createMemberAccounts({ now, share }: Deps) {
  return {
    // SHARE-007 1
    confirm(member: MemberRecord, auth: string | undefined): void {
      if (!member.account) return;
      if (auth === undefined || !matches(member.account, auth)) throw failed();
    },

    async salts(name: string, from: string): Promise<MemberSaltsResultDto> {
      await share.gate(from);
      const found = share.accountOf(name);
      if (found) return { authSalt: found.account.authSalt, wrapSalt: found.account.wrapSalt };
      const fake = (kind: string) =>
        createHmac('sha256', share.saltKey()).update(`${kind}:${name}`).digest().subarray(0, 16).toString('base64url');
      return { authSalt: fake('auth'), wrapSalt: fake('wrap') };
    },

    async signin(dto: PasswordSigninDto, from: string): Promise<{ member: MemberRecord; session: string }> {
      await share.gate(from);
      const found = share.accountOf(dto.name);
      if (!found) {
        matches(DECOY, dto.auth);
        throw failed();
      }
      const state = found.signin ?? SIGNIN_FRESH;
      const wait = signinBlockedUntil(state, now());
      if (wait !== undefined) throw locked(wait);
      const ok = matches(found.account, dto.auth);
      const next = afterSignin(state, ok, now());
      share.saveSignin(found.id, next);
      if (!ok) {
        if (next.retryAt === undefined) throw failed();
        share.note('locked', found.id);
        throw locked(next.retryAt);
      }
      const opened = share.openSession(found.id);
      share.note('signin', found.id);
      return opened;
    },
  };
}
