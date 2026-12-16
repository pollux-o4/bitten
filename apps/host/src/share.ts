// SHARE-001 · ADR-0016: 함께 쓰기 참여자 정책. 초대·세션·허용 목록·한도 판정을 이 한 곳에서만 한다
// (라우트·화면에 참여자 분기를 흩지 않는다, VaultGuard와 같은 방식).

import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  homeName,
  type MemberWorkflowDto,
  memberName,
  type ShareInviteDto,
  type ShareJoinDto,
  type ShareStateDto,
} from '@bitten/contracts';
import {
  KICK_CLEANUP,
  type LeaveChoice,
  type LeaveCleanup,
  leaveCleanup,
  type MemberEvent,
  type MemberStatus,
  roomTransition,
  type SigninState,
} from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { RemoteProbe } from './remote.ts';
import { admit, callerOf, createWindowLimit, isOpenPath, memberTokenOf, type Who } from './share-access.ts';
import { accountRecord } from './share-account.ts';
import { type AuditRecord, type MemberRecord, memberSessions, type ShareConfig } from './share-records.ts';
import { roomSettings } from './share-room.ts';
import { releaseShared } from './shared-gallery.ts';
import type { Store } from './store.ts';

const HOUR = 3_600_000;
const INVITE_TTL = 24 * HOUR;
const INVITE_TTL_MAX = 7 * 24 * HOUR;
const JOIN_PER_MINUTE = 5;
const JOIN_WINDOW_MS = 60_000;
/** 폐기·모르는 참여자 세션(identify·openSession 공통). */
const sessionEnded = () => new HttpError(401, 'member session ended', 'share.sessionEnded');

export { callerOf, MEMBER_COOKIE, type Who } from './share-access.ts';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(16).toString('base64url'); // 128비트
/** 12: 무작위 이름표. 헷갈리는 글자(0·O·1·I)는 뺀다. */
const TAG_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomTag = () => Array.from({ length: 3 }, () => TAG_CHARS[randomInt(TAG_CHARS.length)]).join('');
interface Deps {
  store: Store;
  now: () => number;
  remote: RemoteProbe;
  /** 9: 내보낸 참여자의 대기 작업 취소. */
  cancel: (jobId: string) => Promise<unknown>;
  /** 13: 이 PC의 tailnet 로그인. 모르면 밖에서 온 요청은 모두 손님. */
  ownerLogin?: () => Promise<string | undefined>;
}

export type SharePolicy = ReturnType<typeof createSharePolicy>;

export function createSharePolicy({ store, now, remote, cancel, ownerLogin = async () => undefined }: Deps) {
  const overJoinLimit = createWindowLimit(JOIN_PER_MINUTE, JOIN_WINDOW_MS, now);
  const audit = (kind: AuditRecord['kind'], extra: Omit<AuditRecord, 'id' | 'createdAt' | 'kind'> = {}) =>
    store.shareAudit.save({ id: token(), createdAt: now(), kind, ...extra });
  const config = (): ShareConfig =>
    (store.shareConfig.get('config') as ShareConfig | undefined) ?? {
      id: 'config',
      createdAt: now(),
      enabled: false,
      published: [],
    };
  const live = () => store.shareMembers.list().filter((m) => !m.revoked);

  /** 3: 제공자가 껐거나 공개 인터넷(funnel)에 열려 있으면 함께 쓰기 전체를 끈다. */
  async function ensureOn(): Promise<void> {
    if (!config().enabled) throw new HttpError(503, 'sharing is off', 'share.off');
    if ((await remote()).funnel) throw new HttpError(503, 'sharing is off while funnel is on', 'share.off');
  }

  /** 2: 출발지별 분당 한도(초대 참여·패스키·비밀번호 들어가기 공통). */
  function limitJoin(origin: string): void {
    if (overJoinLimit(origin)) throw new HttpError(429, 'too many join attempts', 'share.tooManyJoins');
  }

  /** SHARE-005 1: 방 안에서 닉네임이 유일한 계정 보유 참여자. */
  const accountOf = (name: string) =>
    live().find((m): m is MemberRecord & { account: NonNullable<MemberRecord['account']> } =>
      Boolean(m.account && m.name === name),
    );

  /** 방 수명 상태(저장 기록 → domain 상태). */
  const statusOf = (m: MemberRecord): MemberStatus => (m.revoked ? 'gone' : m.paused ? 'paused' : 'active');

  /** domain 전이 표로만 상태를 바꾼다. 없거나 나간 참여자는 404, 행위자가 다르면 403. */
  function move(id: string, event: MemberEvent, actor: { host: boolean }): MemberRecord {
    const m = store.shareMembers.get(id);
    const t = m && roomTransition(statusOf(m), event, actor);
    if (t && 'rejected' in t && t.rejected === 'actor')
      throw new HttpError(403, `${event} not allowed`, 'share.notAllowed');
    if (!m || !t || 'rejected' in t) throw new HttpError(404, 'member not found', 'share.memberNotFound');
    return m;
  }

  /** 작업 설정 봉인본(작업 id)과 결과 봉인본(자산 id). O(작업 + 결과). */
  function dropOutcomes(m: MemberRecord): void {
    for (const id of m.jobs) {
      store.sealed.remove(id);
      for (const asset of store.getJob(id)?.assetIds ?? []) store.sealed.remove(asset);
      store.removeJob(id); // SHARE-007 3: 지우기는 작업 기록까지
    }
  }
  function dropAccount(id: string): void {
    store.shareMembers.remove(id);
    for (const p of store.sharePasskeys.list()) if (p.member === id) store.sharePasskeys.remove(p.id);
  }
  const withoutLegacySession = ({ session: _legacy, ...rest }: MemberRecord): MemberRecord => rest;
  /** 남기는 기록: 세션은 끊고, 결과를 지우면 그 정리 상태(GAL-001 6 즐겨찾기·휴지통 id)도 함께 뺀다. */
  const retired = (m: MemberRecord, outcomesGone: boolean): MemberRecord => {
    const { shelf: _shelf, ...rest } = withoutLegacySession(m);
    return { ...(outcomesGone ? rest : withoutLegacySession(m)), revoked: true, sessions: [] };
  };

  /** SHARE-001 9·SHARE-007 2~5: 나가기·내보내기 공통 정리. 세션 끊기·봉인본·계정·공용 사본을 한 번에, 대기 작업은 뒤에 취소. */
  async function retire(m: MemberRecord, c: LeaveCleanup, kind: 'kick' | 'leave'): Promise<void> {
    for (const job of m.jobs) await cancel(job).catch(() => undefined);
    store.transaction(() => {
      if (c.outcomes) dropOutcomes(m);
      if (c.account) dropAccount(m.id);
      else store.shareMembers.save(retired(m, c.outcomes));
      releaseShared(store, m.id, c.shared);
    });
    audit(kind, { member: m.id, ref: c.account ? 'erased' : 'kept' }); // 7: 지운 사실만
  }

  /** SHARE-007 3: 남겨 두기로 나간 계정의 닉네임도 다시 못 쓴다. */
  const nameHeld = (name: string) => store.shareMembers.list().some((m) => m.account && m.name === name);

  return {
    async state(): Promise<ShareStateDto> {
      const off = (await remote()).funnel ? ('funnel' as const) : undefined;
      const { enabled, tag, deviceLink: link, published, memberAssist } = config();
      return {
        ...(off ? { off } : {}),
        enabled,
        ...(tag ? { tag } : {}),
        ...(link ? { deviceLink: link } : {}),
        published,
        memberAssist: !!memberAssist,
        members: live().map((m) => ({ id: m.id, name: m.name, joinedAt: m.createdAt, paused: !!m.paused })),
      };
    },

    async invite(ttl = INVITE_TTL): Promise<ShareInviteDto> {
      await ensureOn();
      const code = token();
      const expiresAt = now() + Math.min(ttl, INVITE_TTL_MAX);
      store.shareInvites.save({ id: sha256(code), createdAt: now(), expiresAt });
      audit('invite');
      return { code, expiresAt };
    },

    /** 1·2·4: 1회용 코드 → 참여자 세션. 판정과 사용 표시는 await 없이 한 번에(동시 요청도 성공 1건). */
    async join(dto: ShareJoinDto, origin: string): Promise<{ member: MemberRecord; session: string }> {
      await ensureOn();
      limitJoin(origin);
      const name = memberName(dto.name);
      if ('rejected' in name) throw new HttpError(400, `name ${name.rejected}`, 'request.invalid');
      const invite = store.shareInvites.get(sha256(dto.code));
      if (!invite || invite.revoked || invite.expiresAt <= now())
        throw new HttpError(410, 'invite expired', 'share.inviteExpired');
      if (invite.usedBy) throw new HttpError(409, 'invite used', 'share.inviteUsed');
      if (dto.account && nameHeld(name.ok)) throw new HttpError(409, 'name taken', 'share.nameTaken');
      const session = token();
      const member: MemberRecord = {
        id: token(),
        createdAt: now(),
        name: name.ok,
        sessions: [sha256(session)],
        jobs: [],
        ...(dto.account ? { account: accountRecord(dto.account) } : {}),
        ...(dto.sealKey ? { sealKey: dto.sealKey } : {}),
      };
      store.shareInvites.save({ ...invite, usedBy: member.id });
      store.shareMembers.save(member);
      audit('join', { member: member.id });
      return { member, session };
    },

    /** SHARE-004 6: 쿠키 없이 여는 패스키 들어가기의 공통 문(꺼짐 503·출발지별 한도 429). */
    async gate(origin: string): Promise<void> {
      await ensureOn();
      limitJoin(origin);
    },

    /** SHARE-004 3: 같은 참여자에게 기기 세션을 하나 더 준다(기존 세션은 그대로). 내보낸 참여자는 401. */
    openSession(memberId: string): { member: MemberRecord; session: string } {
      const m = store.shareMembers.get(memberId);
      if (!m || m.revoked) throw sessionEnded();
      const session = token();
      const member = { ...m, sessions: [...(m.sessions ?? []), sha256(session)] };
      store.shareMembers.save(member);
      return { member, session };
    },

    /** SHARE-005 7: 이 기기 세션만 닫는다(다른 기기 세션은 그대로). */
    closeSession(member: MemberRecord, session: string): void {
      const hash = sha256(session);
      const record = store.shareMembers.get(member.id) ?? member;
      const { session: _legacy, ...rest } = record;
      store.shareMembers.save({ ...rest, sessions: memberSessions(record).filter((s) => s !== hash) });
    },

    accountOf,

    /** SHARE-005 8: 계정별 연속 실패 기록. */
    saveSignin(memberId: string, signin: SigninState): void {
      const m = store.shareMembers.get(memberId);
      if (m) store.shareMembers.save({ ...m, signin });
    },

    /** SHARE-005 4: 가짜 솔트용 방 비밀. 처음 부를 때 만든다. */
    saltKey(): string {
      const c = config();
      if (c.saltKey) return c.saltKey;
      const saltKey = randomBytes(32).toString('base64url');
      store.shareConfig.save({ ...c, saltKey });
      return saltKey;
    },

    /** 10·SHARE-004 7: 감사 기록 한 줄. */
    note(kind: AuditRecord['kind'], member?: string, ref?: string): void {
      audit(kind, { ...(member ? { member } : {}), ...(ref ? { ref } : {}) });
    },

    /** 쿠키에 참여자 세션이 있으면 참여자(폐기·모르는 세션은 401), 없으면 주인 판정(13).
     *  열린 경로(참여·들어가기)는 지난 세션 쿠키를 없는 것으로 본다: 내보낸 기기도 새 초대로 다시 들어온다. */
    async identify(req: IncomingMessage, path = ''): Promise<Who> {
      const raw = memberTokenOf(req.headers);
      const hash = raw ? sha256(raw) : undefined;
      const member = hash ? store.shareMembers.list().find((m) => memberSessions(m).includes(hash)) : undefined;
      const live = member && !member.revoked ? member : undefined;
      if (!live && (!raw || isOpenPath(path))) return { kind: callerOf(req.headers, await ownerLogin()) };
      if (!live) throw sessionEnded();
      return { kind: 'member', member: live };
    },

    /** 8: 허용 목록 판정(share-access). */
    admit,

    workflows(): Pick<MemberWorkflowDto, 'id' | 'name'>[] {
      const open = new Set(config().published);
      return store.customs
        .list()
        .filter((c) => open.has(c.id))
        .map((c) => ({ id: c.id, name: c.name }));
    },

    /** 3: 켜져 있고 funnel이 아닐 때만(실행 판정 share-run이 쓴다). */
    ensureOn,
    published: () => config().published,

    /** 9: 내보내기. 세션 폐기·대기 작업 취소·공용 사본 내리기, 봉인본은 둔다. 이후 그 쿠키는 401. */
    async kick(id: string): Promise<void> {
      await retire(move(id, 'kick', { host: true }), KICK_CLEANUP, 'kick');
    },

    /** SHARE-007: 참여자 스스로 나가기(비밀번호 확인은 계정 쪽). */
    async leave(id: string, choice: LeaveChoice): Promise<void> {
      await retire(move(id, 'leave', { host: false }), leaveCleanup(choice), 'leave');
    },

    setPaused(id: string, paused: boolean): void {
      store.shareMembers.save({ ...move(id, paused ? 'pause' : 'resume', { host: true }), paused });
      audit('pause', { member: id, ref: String(paused) });
    },

    setEnabled(enabled: boolean): void {
      const c = config();
      store.shareConfig.save({ ...c, enabled, ...(enabled && !c.tag ? { tag: randomTag() } : {}) });
      audit('enable', { ref: String(enabled) });
    },

    /** SHARE-001 13: 친구도 Grub 쓰기. */
    setMemberAssist(on: boolean): void {
      store.shareConfig.save({ ...config(), memberAssist: on });
      audit('memberAssist', { ref: String(on) });
    },
    memberAssist: (): boolean => !!config().memberAssist,

    ...roomSettings(store, config, audit),

    /** 12: 홈 화면 이름. 주인 기기는 앱 이름, 그 밖(참여자·손님)은 이름표를 붙인다. */
    homeNameFor(who: Who): string {
      return homeName(who.kind === 'owner' ? undefined : config().tag);
    },

    setPublished(ids: readonly string[]): void {
      const known = new Set(store.customs.ids());
      const bad = ids.filter((id) => !known.has(id));
      if (bad.length) throw new HttpError(400, `unknown custom: ${bad.join(', ')}`, 'request.invalid');
      store.shareConfig.save({ ...config(), published: [...new Set(ids)] });
      audit('publish');
    },
  };
}
