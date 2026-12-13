// SHARE-004 · ADR-0023: 방 안 패스키. 도전값·상한·주소·서명 횟수 판정은 이 한 곳에서만 한다.
// 서명 검증 자체는 PasskeyCrypto 포트(진짜: member-passkey-webauthn.ts, 테스트: 가짜)에 맡긴다.

import { randomBytes } from 'node:crypto';
import { MEMBER_PASSKEY_MAX, type PasskeyResponseDto } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { SharePolicy } from './share.ts';
import type { MemberRecord, PasskeyRecord } from './share-records.ts';
import type { Store } from './store.ts';

const CHALLENGE_TTL = 5 * 60_000;
/** 들고 있는 도전값 상한. 넘치면 가장 오래된 것부터 버려 메모리를 묶는다. */
const CHALLENGE_MAX = 1_000;

type Response = PasskeyResponseDto['response'];
interface Ceremony {
  challenge: string;
  origin: string;
  rpID: string;
}
/** 서명 검증 포트. 실패는 undefined(이유는 밖으로 내지 않는다: 모두 401). */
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

/** 5: 요청 주소(브라우저 Origin) → rpID. 주소가 없거나 이상하면 401. */
function rpOf(origin: string | undefined): { origin: string; rpID: string } {
  try {
    const url = new URL(origin ?? '');
    if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw failed();
    return { origin: url.origin, rpID: url.hostname };
  } catch {
    throw failed();
  }
}

/** 서명 횟수: 둘 다 0이면 횟수를 세지 않는 인증기(대부분의 동기화 패스키), 그 밖은 늘어야 한다. */
export const counterOk = (stored: number, next: number): boolean => (stored === 0 && next === 0) || next > stored;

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

  /** 4: 1회용 · 5분 · 같은 종류·같은 주소. 꺼내는 순간 지운다(재사용 401). */
  function take(challenge: string, kind: Pending['kind'], origin: string): Pending {
    const p = pending.get(challenge);
    pending.delete(challenge);
    if (!p || p.kind !== kind || p.origin !== origin || now() - p.at > CHALLENGE_TTL) throw failed();
    return p;
  }

  const ownedBy = (member: string) => store.sharePasskeys.list().filter((k) => k.member === member);

  return {
    /** 1: 세션이 있는 참여자만. 상한을 미리 알려 등록 화면을 띄우기 전에 막는다. */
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

    /** 6: 세션 없는 새 기기. 꺼짐·출발지 한도는 초대 참여와 같은 문. */
    async loginOptions(rawOrigin: string | undefined, from: string): Promise<unknown> {
      const at = rpOf(rawOrigin);
      await share.gate(from);
      return crypto.loginOptions({ ...at, challenge: issue({ kind: 'login', origin: at.origin }) });
    },

    /** 3·5·6: 검증을 통과하면 같은 참여자의 새 기기 세션. */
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
