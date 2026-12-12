// SHARE-001 · ADR-0016: 함께 쓰기 참여자 정책. 초대·세션·허용 목록·한도 판정을 이 한 곳에서만 한다
// (라우트·화면에 참여자 분기를 흩지 않는다, VaultGuard와 같은 방식).

import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  API,
  MEMBER_API_PREFIX,
  MEMBER_STRING_MAX,
  type MemberRunDto,
  type MemberWorkflowDto,
  memberName,
  type ShareInviteDto,
  type ShareJoinDto,
  type ShareStateDto,
} from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { RemoteProbe } from './remote.ts';
import type { Store } from './store.ts';

const HOUR = 3_600_000;
export const INVITE_TTL = 24 * HOUR;
export const INVITE_TTL_MAX = 7 * 24 * HOUR;
const JOIN_PER_MINUTE = 5;
export const MEMBER_QUEUE_MAX = 2;
export const MEMBER_COOKIE = 'bitten-member';

export interface InviteRecord {
  id: string; // 코드의 sha256(평문은 어디에도 남기지 않는다)
  createdAt: number;
  expiresAt: number;
  usedBy?: string;
  revoked?: boolean;
}
export interface MemberRecord {
  id: string;
  createdAt: number;
  name: string;
  /** 세션 토큰의 sha256. */
  session: string;
  revoked?: boolean;
  /** 9: 잠시 멈춤(새 요청 503). */
  paused?: boolean;
  jobs: string[];
}
/** 10: 누가 무엇을 했는지만. 프롬프트 원문·값·코드는 넣지 않는다. */
export interface AuditRecord {
  id: string;
  createdAt: number;
  kind: 'enable' | 'invite' | 'join' | 'run' | 'kick' | 'pause' | 'publish';
  member?: string;
  ref?: string;
}
export interface ShareConfig {
  id: 'config';
  createdAt: number;
  enabled: boolean;
  published: string[];
}

export type Who = { kind: 'owner' } | { kind: 'member'; member: MemberRecord };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(16).toString('base64url'); // 128비트

/** 8: 참여자 세션이 부를 수 있는 경로. 그 밖은 전부 403(허용 목록). */
const MEMBER_ROUTES: ReadonlyArray<{ method: string; path: RegExp }> = [
  { method: 'GET', path: /^\/api\/member\/(?:me|workflows|jobs)$/ },
  { method: 'POST', path: /^\/api\/member\/runs$/ },
  { method: 'GET', path: /^\/api\/member\/assets\/[\w-]{1,64}\/file$/ },
];

interface Deps {
  store: Store;
  now: () => number;
  remote: RemoteProbe;
  /** 9: 내보낸 참여자의 대기 작업 취소. */
  cancel: (jobId: string) => Promise<unknown>;
}

export type SharePolicy = ReturnType<typeof createSharePolicy>;

export function createSharePolicy({ store, now, remote, cancel }: Deps) {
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
    if (!config().enabled) throw new HttpError(503, 'sharing is off');
    if ((await remote()).funnel) throw new HttpError(503, 'sharing is off while funnel is on');
  }

  function limitJoin(origin: string): void {
    const t = now();
    const recent = (attempts.get(origin) ?? []).filter((at) => t - at < 60_000);
    recent.push(t);
    attempts.set(origin, recent);
    if (recent.length > JOIN_PER_MINUTE) throw new HttpError(429, 'too many join attempts');
  }

  return {
    async state(): Promise<ShareStateDto> {
      const off = (await remote()).funnel ? ('funnel' as const) : undefined;
      const { enabled, published } = config();
      return {
        ...(off ? { off } : {}),
        enabled,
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
      if (!invite || invite.revoked || invite.expiresAt <= now()) throw new HttpError(410, 'invite expired');
      if (invite.usedBy) throw new HttpError(409, 'invite used');
      const session = token();
      const member: MemberRecord = { id: token(), createdAt: now(), name: name.ok, session: sha256(session), jobs: [] };
      store.shareInvites.save({ ...invite, usedBy: member.id });
      store.shareMembers.save(member);
      audit('join', { member: member.id });
      return { member, session };
    },

    /** 쿠키에 참여자 세션이 있으면 참여자. 폐기·모르는 세션은 401. */
    identify(req: IncomingMessage): Who {
      const raw = (req.headers.cookie ?? '')
        .split(';')
        .map((c) => c.trim().split('='))
        .find(([k]) => k === MEMBER_COOKIE)?.[1];
      if (!raw) return { kind: 'owner' };
      const hash = sha256(raw);
      const member = store.shareMembers.list().find((m) => m.session === hash);
      if (!member || member.revoked) throw new HttpError(401, 'member session ended');
      return { kind: 'member', member };
    },

    /** 8: 허용 목록 판정. 업로드는 1차에서 받지 않는다(415). 참여자 경로는 참여자만. */
    admit(who: Who, method: string, path: string): void {
      if (who.kind === 'owner') {
        if (path.startsWith(MEMBER_API_PREFIX)) throw new HttpError(401, 'member session required');
        return;
      }
      if (path === API.uploads) throw new HttpError(415, 'uploads are not accepted from members');
      if (!MEMBER_ROUTES.some((r) => r.method === method && r.path.test(path)))
        throw new HttpError(403, 'not allowed for members');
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
      if (member.paused) throw new HttpError(503, 'member paused');
      if (!config().published.includes(dto.workflowId)) throw new HttpError(404, 'workflow not published');
      const long = Object.entries(dto.values).filter(
        ([, v]) => typeof v === 'string' && Buffer.byteLength(v) > MEMBER_STRING_MAX,
      );
      if (long.length) throw new HttpError(400, `value too long: ${long.map(([k]) => k).join(', ')}`);
      const waiting = member.jobs.filter((id) => ['queued', 'running'].includes(jobStatus(id) ?? '')).length;
      if (waiting >= MEMBER_QUEUE_MAX) throw new HttpError(429, 'member queue full');
    },

    recordRun(member: MemberRecord, workflowId: string, jobIds: readonly string[]): void {
      const fresh = store.shareMembers.get(member.id) ?? member;
      store.shareMembers.save({ ...fresh, jobs: [...fresh.jobs, ...jobIds] });
      audit('run', { member: member.id, ref: workflowId });
    },

    /** 9: 세션 폐기 → 대기 작업 취소. 이후 그 쿠키는 401. */
    async kick(id: string): Promise<void> {
      const m = store.shareMembers.get(id);
      if (!m || m.revoked) throw new HttpError(404, 'member not found');
      store.shareMembers.save({ ...m, revoked: true });
      for (const job of m.jobs) await cancel(job).catch(() => undefined);
      audit('kick', { member: id });
    },

    setPaused(id: string, paused: boolean): void {
      const m = store.shareMembers.get(id);
      if (!m || m.revoked) throw new HttpError(404, 'member not found');
      store.shareMembers.save({ ...m, paused });
      audit('pause', { member: id, ref: String(paused) });
    },

    setEnabled(enabled: boolean): void {
      store.shareConfig.save({ ...config(), enabled });
      audit('enable', { ref: String(enabled) });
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
