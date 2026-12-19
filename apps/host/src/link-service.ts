// SHARE-018: 방 연결 서비스(코드 발급·요청·승인·해제·정책 판정). 서명 형식은 link-signing.
import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  API,
  apiPath,
  type ErrorCode,
  encodeLinkCode,
  type LinkDto,
  type LinkEndpointDto,
  type LinkInviteResultDto,
  type LinkQuotaDto,
  type LinkRequestDto,
  type LinkRequestResultDto,
  type LinkSettingsDto,
  parseLinkCode,
} from '@bitten/contracts';
import { canonicalJson, DEFAULT_LINK_QUOTA, LinkPolicy, linkClockOk, safetyNumber } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { cancelAllLinkJobs } from './link-exec.ts';
import type { LinkRecord } from './link-records.ts';
import { headerOf, signLinkRequest, verifyPeerSignature } from './link-signing.ts';
import type { LinkTransport } from './link-transport.ts';
import type { RemoteProbe } from './remote.ts';
import { fingerprintOfKey, type RoomKey, sha256Base64url, verifyWithRoomKey } from './room-key.ts';
import type { SharePolicy } from './share.ts';
import type { Store } from './store.ts';

export type LinkInbound = { kind: 'request' } | { kind: 'peer'; link: LinkRecord };
export interface LinkServiceDeps {
  store: Store;
  now: () => number;
  remote: RemoteProbe;
  roomKey: () => Promise<RoomKey>;
  transport: LinkTransport;
  share: SharePolicy;
  cancel: (jobId: string) => Promise<unknown>;
}
export type LinkService = ReturnType<typeof createLinkService>;

const PENDING_TTL_MS = 72 * 3600_000;
const MAX_LINKS = 16;
const MAX_PENDING = 5;
const defaultQuota = (): LinkQuotaDto => ({ ...DEFAULT_LINK_QUOTA, maxQueued: DEFAULT_LINK_QUOTA.maxQueued ?? 2 });
const linkErr = (status: number, code: ErrorCode) => new HttpError(status, code, code);

function requestSignPayload(dto: Omit<LinkRequestDto, 'sig'>, targetFp: string): string {
  return `${canonicalJson({ secret: dto.secret, roomKey: dto.roomKey, name: dto.name, endpoint: dto.endpoint, ts: dto.ts })}\n${targetFp}`;
}

export function createLinkService({ store, now, remote, roomKey, transport, share, cancel }: LinkServiceDeps) {
  let cachedKey: Promise<RoomKey> | undefined;
  const getKey = () => (cachedKey ??= roomKey());
  const signedCall = async (endpoint: LinkEndpointDto, method: string, path: string, bodyObj?: unknown) =>
    transport(endpoint, await signLinkRequest(await getKey(), now(), method, path, bodyObj));

  function pruneExpiredPending(): LinkRecord[] {
    const t = now();
    return store.links.list().filter((l) => {
      if (l.status === 'pending-in' && t - l.createdAt >= PENDING_TTL_MS) {
        store.links.remove(l.id);
        return false;
      }
      return true;
    });
  }

  function assertCapacity(records: readonly LinkRecord[]): void {
    const pending = records.filter((l) => l.status === 'pending-in' || l.status === 'pending-out').length;
    if (records.length >= MAX_LINKS || pending >= MAX_PENDING) throw linkErr(429, 'link.tooMany');
  }

  async function isEnabledAndNoFunnel(): Promise<{ enabled: boolean; funnel: boolean; roomName: string }> {
    const [st, rem] = await Promise.all([share.state(), remote()]);
    return { enabled: st.enabled, funnel: Boolean(rem.funnel), roomName: st.tag ? `bitten-${st.tag}` : 'bitten' };
  }

  async function selfEndpoint(): Promise<LinkEndpointDto> {
    const rem = await remote();
    // 15: 서로 다른 tailnet이 보통이라 중계가 있으면 중계 주소가 먼저
    const [key, psk] = rem.relay?.key.split('.') ?? [];
    if (rem.relay && key && psk) return { kind: 'relay', url: rem.relay.url, key, psk };
    if (!rem.url) throw linkErr(503, 'link.unreachable');
    return { kind: 'tailnet', url: rem.url };
  }

  async function toDto(record: LinkRecord): Promise<LinkDto> {
    const key = await getKey();
    return {
      id: record.id,
      name: record.name,
      fingerprint: record.fingerprint,
      safetyNumber: await safetyNumber(key.fingerprint, record.fingerprint),
      status: record.status,
      createdAt: record.createdAt,
      quota: record.quota,
      runs: (record.jobs ?? []).length,
      gpuMin: 0,
      published: record.published,
      membersMayUse: record.membersMayUse,
      reachable: record.status === 'active',
    };
  }

  async function pollPendingOut(record: LinkRecord): Promise<LinkRecord> {
    if (record.status !== 'pending-out' || !record.requestId) return record;
    const res = await signedCall(record.endpoint, 'GET', apiPath(API.linkRequest, { id: record.requestId })).catch(
      () => undefined,
    );
    if (res?.status !== 200 || !res.json || typeof res.json !== 'object') return record;
    if ((res.json as Partial<LinkRequestResultDto>).status !== 'active') return record;
    const updated: LinkRecord = { ...record, status: 'active' };
    store.links.save(updated);
    return updated;
  }

  return {
    getKey,
    signedCall,

    async verifyInbound(req: IncomingMessage, url: URL, rawBody: Uint8Array): Promise<LinkInbound> {
      const method = (req.method ?? 'GET').toUpperCase();
      const { enabled, funnel } = await isEnabledAndNoFunnel();
      const fp = headerOf(req, 'x-bitten-room');
      const live = pruneExpiredPending();
      const link = fp ? live.find((l) => l.fingerprint === fp) : undefined;
      const verdict = LinkPolicy.admit({ enabled, funnel, status: link?.status, method, path: url.pathname });
      if (!verdict.ok) throw linkErr(verdict.httpStatus, verdict.code);
      if (method === 'POST' && url.pathname === API.linkRequests) return { kind: 'request' };
      if (!link) throw linkErr(401, 'link.unknownRoom');
      await verifyPeerSignature({ store, now }, { req, method, url, rawBody, fp, link });
      return { kind: 'peer', link };
    },

    async createInvite(ttlMin = 60): Promise<LinkInviteResultDto> {
      const { enabled, funnel, roomName } = await isEnabledAndNoFunnel();
      if (!enabled || funnel) throw linkErr(503, 'link.disabled');
      const key = await getKey();
      const secret = randomBytes(32).toString('base64url');
      const expiresAt = now() + ttlMin * 60_000;
      const endpoint = await selfEndpoint();
      store.linkInvites.save({
        id: randomUUID(),
        createdAt: now(),
        secretHash: sha256Base64url(secret),
        expiresAt,
        used: false,
      });
      return {
        code: encodeLinkCode({
          name: roomName.slice(0, 32),
          fingerprint: key.fingerprint,
          secret,
          expiresAt,
          endpoint,
        }),
        expiresAt,
      };
    },

    async listLinks(): Promise<LinkDto[]> {
      const records = await Promise.all(pruneExpiredPending().map(pollPendingOut));
      return Promise.all(records.map(toDto));
    },

    async joinLink(rawCode: string): Promise<LinkDto> {
      const { enabled, funnel, roomName } = await isEnabledAndNoFunnel();
      if (!enabled || funnel) throw linkErr(503, 'link.disabled');
      assertCapacity(pruneExpiredPending());
      const parsed = parseLinkCode(rawCode);
      if (!parsed) throw linkErr(400, 'link.codeInvalid');
      const key = await getKey();
      const endpoint = await selfEndpoint();
      const ts = now();
      const base = { secret: parsed.secret, roomKey: key.publicKey, name: roomName.slice(0, 32), endpoint, ts };
      const reqBody: LinkRequestDto = { ...base, sig: await key.sign(requestSignPayload(base, parsed.fingerprint)) };
      const res = await transport(parsed.endpoint, {
        method: 'POST',
        path: API.linkRequests,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(reqBody),
      });
      if (res.status >= 400) {
        const code = ((res.json as { code?: ErrorCode } | undefined)?.code ?? 'link.unreachable') as ErrorCode;
        throw linkErr(code === 'link.keyMismatch' ? 400 : res.status, code);
      }
      const result = res.json as LinkRequestResultDto;
      const peerFp = await fingerprintOfKey(result.roomKey);
      const sigOk = await verifyWithRoomKey(`${result.requestId}\n${key.fingerprint}`, result.sig, result.roomKey);
      if (peerFp !== parsed.fingerprint || !sigOk) throw linkErr(400, 'link.keyMismatch');

      const record: LinkRecord = {
        id: randomUUID(),
        createdAt: now(),
        name: parsed.name,
        fingerprint: peerFp,
        roomKey: result.roomKey,
        status: 'pending-out',
        endpoint: parsed.endpoint,
        quota: defaultQuota(),
        published: [],
        membersMayUse: false,
        requestId: result.requestId,
      };
      store.links.save(record);
      return toDto(record);
    },

    async handleRequest(dto: LinkRequestDto): Promise<LinkRequestResultDto> {
      if (!linkClockOk(dto.ts, now())) throw linkErr(401, 'link.clock');
      const key = await getKey();
      if (!(await verifyWithRoomKey(requestSignPayload(dto, key.fingerprint), dto.sig, dto.roomKey))) {
        throw linkErr(401, 'link.keyMismatch');
      }
      assertCapacity(pruneExpiredPending());
      const invite = store.linkInvites.list().find((i) => i.secretHash === sha256Base64url(dto.secret));
      if (!invite) throw linkErr(401, 'link.codeInvalid');
      if (invite.used) throw linkErr(409, 'link.codeUsed');
      if (now() >= invite.expiresAt) throw linkErr(410, 'link.codeExpired');

      store.linkInvites.save({ ...invite, used: true });
      const peerFp = await fingerprintOfKey(dto.roomKey);
      const requestId = randomUUID();
      store.links.save({
        id: requestId,
        createdAt: now(),
        name: dto.name,
        fingerprint: peerFp,
        roomKey: dto.roomKey,
        status: 'pending-in',
        endpoint: dto.endpoint,
        quota: defaultQuota(),
        published: [],
        membersMayUse: false,
        requestId,
      });
      return { requestId, roomKey: key.publicKey, sig: await key.sign(`${requestId}\n${peerFp}`), status: 'pending' };
    },

    async getRequestStatus(link: LinkRecord, requestId: string): Promise<LinkRequestResultDto> {
      if (link.id !== requestId && link.requestId !== requestId) throw linkErr(404, 'link.notFound');
      const key = await getKey();
      return {
        requestId,
        roomKey: key.publicKey,
        sig: await key.sign(`${requestId}\n${link.fingerprint}`),
        status: link.status === 'active' ? 'active' : 'pending',
      };
    },

    async approveLink(id: string): Promise<LinkDto> {
      const record = store.links.get(id);
      if (!record) throw linkErr(404, 'link.notFound');
      if (record.status !== 'pending-in') throw linkErr(409, 'link.notPending');
      const updated: LinkRecord = { ...record, status: 'active' };
      store.links.save(updated);
      return toDto(updated);
    },

    async patchLink(id: string, dto: LinkSettingsDto): Promise<LinkDto> {
      const record = store.links.get(id);
      if (!record) throw linkErr(404, 'link.notFound');
      const updated: LinkRecord = {
        ...record,
        ...(dto.membersMayUse !== undefined ? { membersMayUse: dto.membersMayUse } : {}),
      };
      store.links.save(updated);
      return toDto(updated);
    },

    async deleteLink(id: string): Promise<void> {
      const record = store.links.get(id);
      if (!record) throw linkErr(404, 'link.notFound');
      await cancelAllLinkJobs(store, cancel, record);
      store.links.remove(id);
      await signedCall(record.endpoint, 'DELETE', API.linkConnection).catch(() => undefined);
    },

    async handleDisconnect(link: LinkRecord): Promise<void> {
      await cancelAllLinkJobs(store, cancel, link);
      store.links.remove(link.id);
    },
  };
}
