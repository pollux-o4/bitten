// SHARE-004 · ADR-0026

import { randomBytes } from 'node:crypto';
import { MEMBER_PASSKEY_MAX, type PasskeyResponseDto } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { SharePolicy } from './share.ts';
import type { MemberRecord, PasskeyRecord } from './share-records.ts';
import type { Store } from './store.ts';

const CHALLENGE_TTL = 5 * 60_000;
const CHALLENGE_MAX = 1_000;

type Response = PasskeyResponseDto['response'];
interface Ceremony {
  challenge: string;
  origin: string;
  rpID: string;
}
export interface PasskeyCrypto {
  registerOptions(a: Ceremony & { user: { id: string; name: string }; exclude: string[] }): Promise<unknown>;
  loginOptions(a: Ceremony): Promise<unknown>;
  verifyRegister(
    a: Ceremony & { response: Response },
  ): Promise<{ id: string; publicKey: string; counter: number } | undefined>;
  verifyLogin(
    a: Ceremony & { response: Response; credential: Pick<PasskeyRecord, 'id' | 'publicKey' | 'counter'> },
  ): Promise<{ counter: number } | undefined>;
}

interface Pending {
  kind: 'register' | 'login';
  member?: string;
  origin: string;
  at: number;
}

interface Deps {
  store: Store;
  now: () => number;
  crypto: PasskeyCrypto;
  share: Pick<SharePolicy, 'gate' | 'openSession' | 'note'>;
}

const failed = () => new HttpError(401, 'passkey not verified', 'share.passkeyFailed');
const atLimit = () => new HttpError(409, 'passkey limit', 'share.passkeyLimit');

function rpOf(origin: string | undefined): { origin: string; rpID: string } {
  try {
    const url = new URL(origin ?? '');
    if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw failed();
    return { origin: url.origin, rpID: url.hostname };
  } catch {
    throw failed();
  }
}

/** 둘 다 0이면 횟수를 세지 않는 인증기(대부분의 동기화 패스키). */
const counterOk = (stored: number, next: number): boolean => (stored === 0 && next === 0) || next > stored;

export type MemberPasskeys = ReturnType<typeof createMemberPasskeys>;

export function createMemberPasskeys({ store, now, crypto, share }: Deps) {
  const pending = new Map<string, Pending>();

  function issue(p: Omit<Pending, 'at'>): string {
    const t = now();
    // Map은 넣은 순서 = 발급 시각 순. 앞에서부터 만료·초과분만 걷어 상각 O(1)로 정리한다.
    for (const [k, v] of pending) {
      if (t - v.at <= CHALLENGE_TTL && pending.size < CHALLENGE_MAX) break;
      pending.delete(k);
    }
    const challenge = randomBytes(32).toString('base64url');
    pending.set(challenge, { ...p, at: t });
    return challenge;
  }

  function take(challenge: string, kind: Pending['kind'], origin: string): Pending {
    const p = pending.get(challenge);
    pending.delete(challenge);
    if (!p || p.kind !== kind || p.origin !== origin || now() - p.at > CHALLENGE_TTL) throw failed();
    return p;
  }

  const ownedBy = (member: string) => store.sharePasskeys.list().filter((k) => k.member === member);

  return {
    async registerOptions(member: MemberRecord, rawOrigin: string | undefined): Promise<unknown> {
      const at = rpOf(rawOrigin);
      const mine = ownedBy(member.id);
      if (mine.length >= MEMBER_PASSKEY_MAX) throw atLimit();
      const challenge = issue({ kind: 'register', member: member.id, origin: at.origin });
      return crypto.registerOptions({
        ...at,
        challenge,
        user: { id: member.id, name: member.name },
        exclude: mine.map((k) => k.id),
      });
    },

    async register(
      member: MemberRecord,
      dto: PasskeyResponseDto,
      rawOrigin: string | undefined,
    ): Promise<{ id: string }> {
      const at = rpOf(rawOrigin);
      const p = take(dto.challenge, 'register', at.origin);
      if (p.member !== member.id) throw failed();
      if (ownedBy(member.id).length >= MEMBER_PASSKEY_MAX) throw atLimit();
      const ok = await crypto.verifyRegister({ ...at, challenge: dto.challenge, response: dto.response });
      if (!ok || store.sharePasskeys.get(ok.id)) throw failed();
      store.sharePasskeys.save({ ...ok, createdAt: now(), member: member.id, rpID: at.rpID });
      share.note('passkey', member.id);
      return { id: ok.id };
    },

    async loginOptions(rawOrigin: string | undefined, from: string): Promise<unknown> {
      const at = rpOf(rawOrigin);
      await share.gate(from);
      return crypto.loginOptions({ ...at, challenge: issue({ kind: 'login', origin: at.origin }) });
    },

    async login(dto: PasskeyResponseDto, rawOrigin: string | undefined, from: string) {
      const at = rpOf(rawOrigin);
      await share.gate(from);
      take(dto.challenge, 'login', at.origin);
      const key = store.sharePasskeys.get(String(dto.response.id ?? ''));
      if (!key || key.rpID !== at.rpID) throw failed();
      const ok = await crypto.verifyLogin({ ...at, challenge: dto.challenge, response: dto.response, credential: key });
      if (!ok || !counterOk(key.counter, ok.counter)) throw failed();
      const opened = share.openSession(key.member);
      store.sharePasskeys.save({ ...key, counter: ok.counter });
      share.note('signin', key.member);
      return opened;
    },
  };
}
