// SHARE-001 · ADR-0016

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
import { removeMemberSubscriptions } from './push/subscriptions.ts';
import type { RemoteProbe } from './remote.ts';
import { admit, callerOf, createWindowLimit, isOpenPath, memberTokenOf, type Who } from './share-access.ts';
import { accountRecord } from './share-account.ts';
import { quotaActions } from './share-quota.ts';
import { type AuditRecord, type MemberRecord, memberSessions, type ShareConfig } from './share-records.ts';
import { roomSettings } from './share-room.ts';
import { releaseShared } from './shared-gallery.ts';
import type { Store } from './store.ts';

const HOUR = 3_600_000;
const INVITE_TTL = 24 * HOUR;
const INVITE_TTL_MAX = 7 * 24 * HOUR;
const JOIN_PER_MINUTE = 5;
const JOIN_WINDOW_MS = 60_000;
const sessionEnded = () => new HttpError(401, 'member session ended', 'share.sessionEnded');

export { callerOf, MEMBER_COOKIE, type Who } from './share-access.ts';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(16).toString('base64url');
const TAG_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomTag = () => Array.from({ length: 3 }, () => TAG_CHARS[randomInt(TAG_CHARS.length)]).join('');
interface Deps {
  store: Store;
  now: () => number;
  remote: RemoteProbe;
  cancel: (jobId: string) => Promise<unknown>;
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

  async function ensureOn(): Promise<void> {
    if (!config().enabled) throw new HttpError(503, 'sharing is off', 'share.off');
    if ((await remote()).funnel) throw new HttpError(503, 'sharing is off while funnel is on', 'share.off');
  }

  function limitJoin(origin: string): void {
    if (overJoinLimit(origin)) throw new HttpError(429, 'too many join attempts', 'share.tooManyJoins');
  }

  const accountOf = (name: string) =>
    live().find((m): m is MemberRecord & { account: NonNullable<MemberRecord['account']> } =>
      Boolean(m.account && m.name === name),
    );

  const statusOf = (m: MemberRecord): MemberStatus => (m.revoked ? 'gone' : m.paused ? 'paused' : 'active');

  function move(id: string, event: MemberEvent, actor: { host: boolean }): MemberRecord {
    const m = store.shareMembers.get(id);
    const t = m && roomTransition(statusOf(m), event, actor);
    if (t && 'rejected' in t && t.rejected === 'actor')
      throw new HttpError(403, `${event} not allowed`, 'share.notAllowed');
    if (!m || !t || 'rejected' in t) throw new HttpError(404, 'member not found', 'share.memberNotFound');
    return m;
  }

  function dropOutcomes(m: MemberRecord): void {
    for (const id of m.jobs) {
      store.sealed.remove(id);
      for (const asset of store.getJob(id)?.assetIds ?? []) store.sealed.remove(asset);
      store.removeJob(id);
    }
  }
  function dropAccount(id: string): void {
    store.shareMembers.remove(id);
    for (const p of store.sharePasskeys.list()) if (p.member === id) store.sharePasskeys.remove(p.id);
  }
  const withoutLegacySession = ({ session: _legacy, ...rest }: MemberRecord): MemberRecord => rest;
  const retired = (m: MemberRecord, outcomesGone: boolean): MemberRecord => {
    const { shelf: _shelf, ...rest } = withoutLegacySession(m);
    return { ...(outcomesGone ? rest : withoutLegacySession(m)), revoked: true, sessions: [] };
  };

  async function retire(m: MemberRecord, c: LeaveCleanup, kind: 'kick' | 'leave'): Promise<void> {
    for (const job of m.jobs) await cancel(job).catch(() => undefined);
    store.transaction(() => {
      if (c.outcomes) dropOutcomes(m);
      if (c.account) dropAccount(m.id);
      else store.shareMembers.save(retired(m, c.outcomes));
      releaseShared(store, m.id, c.shared);
      removeMemberSubscriptions(store, m.id);
    });
    audit(kind, { member: m.id, ref: c.account ? 'erased' : 'kept' });
  }

  const nameHeld = (name: string) => store.shareMembers.list().some((m) => m.account && m.name === name);
  const quota = quotaActions(store, audit);
  const { runsOf } = quota;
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
        members: live().map((m) => ({
          id: m.id,
          name: m.name,
          joinedAt: m.createdAt,
          paused: !!m.paused,
          noAssist: !!m.noAssist,
          ...(m.quota ? { quota: m.quota } : {}),
          runs: runsOf(m),
        })),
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

    /** 판정과 사용 표시는 await 없이 한 번에(동시 요청도 성공 1건). */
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

    async gate(origin: string): Promise<void> {
      await ensureOn();
      limitJoin(origin);
    },

    openSession(memberId: string): { member: MemberRecord; session: string } {
      const m = store.shareMembers.get(memberId);
      if (!m || m.revoked) throw sessionEnded();
      const session = token();
      const member = { ...m, sessions: [...(m.sessions ?? []), sha256(session)] };
      store.shareMembers.save(member);
      return { member, session };
    },

    closeSession(member: MemberRecord, session: string): void {
      const hash = sha256(session);
      const record = store.shareMembers.get(member.id) ?? member;
      const { session: _legacy, ...rest } = record;
      store.shareMembers.save({ ...rest, sessions: memberSessions(record).filter((s) => s !== hash) });
    },

    accountOf,

    saveSignin(memberId: string, signin: SigninState): void {
      const m = store.shareMembers.get(memberId);
      if (m) store.shareMembers.save({ ...m, signin });
    },

    /** 가짜 솔트용 방 비밀. */
    saltKey(): string {
      const c = config();
      if (c.saltKey) return c.saltKey;
      const saltKey = randomBytes(32).toString('base64url');
      store.shareConfig.save({ ...c, saltKey });
      return saltKey;
    },

    note(kind: AuditRecord['kind'], member?: string, ref?: string): void {
      audit(kind, { ...(member ? { member } : {}), ...(ref ? { ref } : {}) });
    },

    /** 열린 경로는 지난 세션 쿠키를 무시(내보낸 기기도 새 초대로 재참여). */
    async identify(req: IncomingMessage, path = ''): Promise<Who> {
      const raw = memberTokenOf(req.headers);
      const hash = raw ? sha256(raw) : undefined;
      const member = hash ? store.shareMembers.list().find((m) => memberSessions(m).includes(hash)) : undefined;
      const live = member && !member.revoked ? member : undefined;
      if (!live && (!raw || isOpenPath(path))) return { kind: callerOf(req.headers, await ownerLogin()) };
      if (!live) throw sessionEnded();
      return { kind: 'member', member: live };
    },

    admit,

    workflows(): Pick<MemberWorkflowDto, 'id' | 'name'>[] {
      const open = new Set(config().published);
      return store.customs
        .list()
        .filter((c) => open.has(c.id))
        .map((c) => ({ id: c.id, name: c.name }));
    },

    ensureOn,
    published: () => config().published,

    async kick(id: string): Promise<void> {
      await retire(move(id, 'kick', { host: true }), KICK_CLEANUP, 'kick');
    },

    async leave(id: string, choice: LeaveChoice): Promise<void> {
      await retire(move(id, 'leave', { host: false }), leaveCleanup(choice), 'leave');
    },

    setPaused(id: string, paused: boolean): void {
      store.shareMembers.save({ ...move(id, paused ? 'pause' : 'resume', { host: true }), paused });
      audit('pause', { member: id, ref: String(paused) });
    },

    ...quota,
    setEnabled(enabled: boolean): void {
      const c = config();
      store.shareConfig.save({ ...c, enabled, ...(enabled && !c.tag ? { tag: randomTag() } : {}) });
      audit('enable', { ref: String(enabled) });
    },

    setMemberAssist(on: boolean): void {
      store.shareConfig.save({ ...config(), memberAssist: on });
      audit('memberAssist', { ref: String(on) });
    },
    /** 그 사람만 막기·풀기. 없는 사람 404. */
    setMemberAssistOf(id: string, on: boolean): void {
      const m = store.shareMembers.get(id);
      if (!m || m.revoked) throw new HttpError(404, 'member not found', 'share.memberNotFound');
      store.shareMembers.save({ ...m, noAssist: !on });
      audit('memberAssist', { member: id, ref: String(on) });
    },
    /** 쓰는 조건(방장 도우미 켜짐은 assist가 본다): 전체 켜짐 ∧ 그 사람 안 막힘. */
    memberAssist: (id: string): boolean => !!config().memberAssist && !store.shareMembers.get(id)?.noAssist,

    ...roomSettings(store, config, audit),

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
