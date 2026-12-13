// SHARE-001 · ADR-0016: 함께 쓰기 참여자 정책. 초대·세션·허용 목록·한도 판정을 이 한 곳에서만 한다
// (라우트·화면에 참여자 분기를 흩지 않는다, VaultGuard와 같은 방식).

import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  API,
  homeName,
  MEMBER_API_PREFIX,
  MEMBER_STRING_MAX,
  type MemberRunDto,
  type MemberWorkflowDto,
  memberName,
  roomTag,
  type ShareInviteDto,
  type ShareJoinDto,
  type ShareStateDto,
} from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { RemoteProbe } from './remote.ts';
import { type AuditRecord, type MemberRecord, memberSessions, type ShareConfig } from './share-records.ts';
import type { Store } from './store.ts';

const HOUR = 3_600_000;
const INVITE_TTL = 24 * HOUR;
const INVITE_TTL_MAX = 7 * 24 * HOUR;
const JOIN_PER_MINUTE = 5;
const JOIN_WINDOW_MS = 60_000;
const MEMBER_QUEUE_MAX = 2;
/** 폐기·모르는 참여자 세션(identify·openSession 공통). */
const sessionEnded = () => new HttpError(401, 'member session ended', 'share.sessionEnded');

export const MEMBER_COOKIE = 'bitten-member';

export type Who = { kind: 'owner' } | { kind: 'guest' } | { kind: 'member'; member: MemberRecord };

const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
/** 프록시를 거쳤다는 표시. 하나라도 있으면 이 PC에서 직접 온 요청이 아니다. */
const RELAYED = [
  'tailscale-user-login',
  'tailscale-funnel-request',
  'x-forwarded-for',
  'x-forwarded-host',
  'forwarded',
];

/**
 * 13: 참여자 쿠키가 없는 요청의 주인 판정(순수). host는 127.0.0.1에만 열려 밖의 요청은 모두 tailscale serve를 거치고,
 * serve는 보낸 사람의 tailnet 로그인을 머리글로 붙인다(클라이언트가 보낸 같은 머리글은 serve가 지운다).
 * 이 PC에서 직접 온 요청 또는 이 PC 주인 로그인 → owner, 그 밖(공유받은 사람·태그 기기·로그인 모름) → guest.
 */
export function callerOf(headers: IncomingMessage['headers'], ownerLogin: string | undefined): 'owner' | 'guest' {
  const login = headers['tailscale-user-login'];
  if (!login && LOOPBACK.test(headers.host ?? '') && !RELAYED.some((h) => h in headers)) return 'owner';
  return ownerLogin && login === ownerLogin ? 'owner' : 'guest';
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(16).toString('base64url'); // 128비트
/** 12: 무작위 이름표. 헷갈리는 글자(0·O·1·I)는 뺀다. */
const TAG_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomTag = () => Array.from({ length: 3 }, () => TAG_CHARS[randomInt(TAG_CHARS.length)]).join('');
/** 세션 없이도 열리는 경로: 초대 참여, 앱 정보(브라우저가 쿠키 없이 받는다). */
const OPEN_PATHS: ReadonlySet<string> = new Set([
  API.shareJoin,
  API.appManifest,
  // SHARE-004 3: 새 기기는 세션이 없어 패스키로 들어온다.
  API.memberSessionChallenges,
  API.memberSessions,
]);

/** 8: 참여자 세션이 부를 수 있는 경로. 그 밖은 전부 403(허용 목록). */
const MEMBER_ROUTES: ReadonlyArray<{ method: string; path: RegExp }> = [
  { method: 'GET', path: /^\/api\/member\/(?:me|workflows|jobs)$/ },
  { method: 'POST', path: /^\/api\/member\/(?:runs|passkeys(?:\/challenges)?)$/ },
  { method: 'GET', path: /^\/api\/member\/assets\/[\w-]{1,64}\/file$/ },
];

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
  const attempts = new Map<string, number[]>();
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

  /** 2: 출발지별 1분 창. 창 밖 기록은 버려 출발지 수만큼만 메모리를 쓴다. */
  function limitJoin(origin: string): void {
    const t = now();
    for (const [key, list] of attempts) if (t - (list.at(-1) ?? 0) >= JOIN_WINDOW_MS) attempts.delete(key);
    const recent = (attempts.get(origin) ?? []).filter((at) => t - at < JOIN_WINDOW_MS);
    recent.push(t);
    attempts.set(origin, recent);
    if (recent.length > JOIN_PER_MINUTE) throw new HttpError(429, 'too many join attempts', 'share.tooManyJoins');
  }

  /** 아직 내보내지 않은 참여자. 없으면 404(관리 동작의 공통 전제). */
  function liveMember(id: string): MemberRecord {
    const m = store.shareMembers.get(id);
    if (!m || m.revoked) throw new HttpError(404, 'member not found', 'share.memberNotFound');
    return m;
  }

  return {
    async state(): Promise<ShareStateDto> {
      const off = (await remote()).funnel ? ('funnel' as const) : undefined;
      const { enabled, tag, published } = config();
      return {
        ...(off ? { off } : {}),
        enabled,
        ...(tag ? { tag } : {}),
        published,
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
      const session = token();
      const member: MemberRecord = { id: token(), createdAt: now(), name: name.ok, sessions: [sha256(session)], jobs: [] };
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

    /** 10·SHARE-004 7: 감사 기록 한 줄. */
    note(kind: AuditRecord['kind'], member?: string): void {
      audit(kind, member ? { member } : {});
    },

    /** 쿠키에 참여자 세션이 있으면 참여자(폐기·모르는 세션은 401), 없으면 주인 판정(13). */
    async identify(req: IncomingMessage): Promise<Who> {
      const raw = (req.headers.cookie ?? '')
        .split(';')
        .map((c) => c.trim().split('='))
        .find(([k]) => k === MEMBER_COOKIE)?.[1];
      if (!raw) return { kind: callerOf(req.headers, await ownerLogin()) };
      const hash = sha256(raw);
      const member = store.shareMembers.list().find((m) => memberSessions(m).includes(hash));
      if (!member || member.revoked) throw sessionEnded();
      return { kind: 'member', member };
    },

    /** 8: 허용 목록 판정. 업로드는 1차에서 받지 않는다(415). 참여자 경로는 참여자만. */
    admit(who: Who, method: string, path: string): void {
      if (OPEN_PATHS.has(path)) return;
      if (who.kind === 'guest') {
        throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
      }
      if (who.kind === 'owner') {
        if (path.startsWith(MEMBER_API_PREFIX)) throw new HttpError(401, 'member session required', 'share.memberOnly');
        return;
      }
      if (path === API.uploads) throw new HttpError(415, 'uploads are not accepted from members', 'upload.type');
      if (!MEMBER_ROUTES.some((r) => r.method === method && r.path.test(path)))
        throw new HttpError(403, 'not allowed for members', 'share.notAllowed');
    },

    workflows(): MemberWorkflowDto[] {
      const open = new Set(config().published);
      return store.customs
        .list()
        .filter((c) => open.has(c.id))
        .map((c) => ({ id: c.id, name: c.name, exposed: c.exposed }));
    },

    /** 5·7·9: 실행 전 판정. 통과하면 공개 워크플로 id(실행은 호출 쪽이 커스텀 실행으로 한다). */
    async checkRun(member: MemberRecord, dto: MemberRunDto, jobStatus: (id: string) => string | undefined) {
      await ensureOn();
      if (member.paused) throw new HttpError(503, 'member paused', 'share.paused');
      if (!config().published.includes(dto.workflowId))
        throw new HttpError(404, 'workflow not published', 'share.notPublished');
      const long = Object.entries(dto.values).filter(
        ([, v]) => typeof v === 'string' && Buffer.byteLength(v) > MEMBER_STRING_MAX,
      );
      if (long.length)
        throw new HttpError(400, `value too long: ${long.map(([k]) => k).join(', ')}`, 'request.invalid');
      const waiting = member.jobs.filter((id) => ['queued', 'running'].includes(jobStatus(id) ?? '')).length;
      if (waiting >= MEMBER_QUEUE_MAX) throw new HttpError(429, 'member queue full', 'share.queueFull');
    },

    recordRun(member: MemberRecord, workflowId: string, jobIds: readonly string[]): void {
      const fresh = store.shareMembers.get(member.id) ?? member;
      store.shareMembers.save({ ...fresh, jobs: [...fresh.jobs, ...jobIds] });
      audit('run', { member: member.id, ref: workflowId });
    },

    /** 9: 세션 폐기 → 대기 작업 취소. 이후 그 쿠키는 401. */
    async kick(id: string): Promise<void> {
      const m = liveMember(id);
      store.shareMembers.save({ ...m, revoked: true });
      for (const job of m.jobs) await cancel(job).catch(() => undefined);
      audit('kick', { member: id });
    },

    setPaused(id: string, paused: boolean): void {
      store.shareMembers.save({ ...liveMember(id), paused });
      audit('pause', { member: id, ref: String(paused) });
    },

    setEnabled(enabled: boolean): void {
      const c = config();
      store.shareConfig.save({ ...c, enabled, ...(enabled && !c.tag ? { tag: randomTag() } : {}) });
      audit('enable', { ref: String(enabled) });
    },

    /** 12: 방 이름표 바꾸기. 규칙 밖은 400. */
    setTag(raw: string): void {
      const tag = roomTag(raw);
      if ('rejected' in tag) throw new HttpError(400, 'invalid room tag', 'request.invalid');
      store.shareConfig.save({ ...config(), tag: tag.ok });
      audit('tag', { ref: tag.ok });
    },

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

/** 2: 출발지 키. tailscale serve 뒤에서는 모두 루프백이라 serve가 붙인 사용자·주소 머리글을 먼저 본다. */
export function originOf(req: IncomingMessage): string {
  const h = req.headers;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    pick(h['tailscale-user-login']) ??
    pick(h['x-forwarded-for'])?.split(',')[0]?.trim() ??
    req.socket.remoteAddress ??
    'unknown'
  );
}
