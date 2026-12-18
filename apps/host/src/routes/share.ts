// SHARE-001

import {
  API,
  ASSIST_BODY_MAX,
  appManifest,
  MEMBER_BODY_MAX,
  MemberLeaveDto,
  type MemberMeDto,
  MemberQuotaDto,
  MemberRunDto,
  MemberSaltsDto,
  MemberShelfActDto,
  type MemberSigninResultDto,
  type MemberWorkflowDto,
  OwnerClaimDto,
  PASSKEY_BODY_MAX,
  PasskeyResponseDto,
  PasswordSigninDto,
  ShareDeviceLinkDto,
  ShareEnabledDto,
  ShareInviteCreateDto,
  ShareJoinDto,
  SharePauseDto,
  SharePublishedDto,
  ShareTagDto,
} from '@bitten/contracts';
import { assistChatWire } from '@bitten/contracts/wire';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readBytes, readJson, readWire, route } from '../http/route.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import { enginesFor, jobsFor } from '../jobs/view.ts';
import { type ShelfChange, shelfAct, shelfDto, shelfExpire } from '../member-shelf.ts';
import { ownerCookie } from '../owner-pairing.ts';
import { callerOf, MEMBER_COOKIE, memberTokenOf, originOf, type Who } from '../share-access.ts';
import type { MemberRecord } from '../share-records.ts';
import { memberRun } from '../share-run.ts';
import { memberOptions } from '../workflow-run.ts';
import { previewReply } from './jobs.ts';
import { engineStatuses } from './system.ts';

const memberCookie = (session: string, extra = '') =>
  `${MEMBER_COOKIE}=${session}; HttpOnly; Secure; SameSite=Strict; Path=/${extra}`;

const ownedBy = (deps: Required<HostDeps>, m: MemberRecord) =>
  new Set(m.jobs.flatMap((j) => deps.store.getJob(j)?.assetIds ?? []));
function commitShelf(deps: Required<HostDeps>, m: MemberRecord, { shelf, purge }: ShelfChange) {
  if (purge.length) {
    const gone = new Set(purge);
    for (const id of purge) deps.store.sealed.remove(id);
    for (const jobId of m.jobs) {
      const job = deps.store.getJob(jobId);
      if (job?.assetIds.some((a) => gone.has(a)))
        deps.store.saveJob({ ...job, assetIds: job.assetIds.filter((a) => !gone.has(a)) });
    }
  }
  deps.store.shareMembers.save({ ...m, shelf });
  return { json: shelfDto(shelf) };
}

const memberOf = (who: Who): MemberRecord => {
  if (who.kind !== 'member') throw new HttpError(401, 'member session required', 'share.memberOnly');
  return who.member;
};

export const shareRoutes: Route[] = [
  // SHARE-016: 짝 코드는 이 PC에서만 만들고, 교환 실패는 이유를 하나로(코드 존재를 숨김).
  route('POST', API.ownerPairings, ({ pairing, who, req }) => {
    const local = who.kind === 'owner' && callerOf(req.headers, undefined) === 'owner';
    const issued = pairing.issue(local);
    if ('error' in issued) throw new HttpError(403, 'pair from this PC only', 'share.pairLocalOnly');
    return { status: 201, json: issued };
  }),
  route('POST', API.ownerDevices, async ({ pairing, req }) => {
    const dto = parseDto(OwnerClaimDto, await readJson(req, 512));
    const claimed = pairing.claim(dto.code);
    if ('error' in claimed) throw new HttpError(401, 'pair code invalid', 'share.pairInvalid');
    return {
      status: 201,
      json: { ok: true },
      headers: { 'set-cookie': ownerCookie(claimed.token, '; Max-Age=31536000') },
    };
  }),
  route('GET', API.share, async ({ share }) => ({ json: await share.state() })),
  route('POST', API.shareInvites, async ({ plan, share, req }) => {
    plan.require('share');
    const bytes = await readBytes(req, 1024);
    let raw: unknown = {};
    if (bytes.length > 0) {
      try {
        raw = JSON.parse(Buffer.from(bytes).toString('utf8'));
      } catch {
        throw new HttpError(400, 'invalid json', 'request.invalid');
      }
    }
    return { json: await share.invite(parseDto(ShareInviteCreateDto, raw)) };
  }),
  route('PUT', API.shareEnabled, async ({ share, req }) => {
    share.setEnabled(parseDto(ShareEnabledDto, await readJson(req)).enabled);
    return { status: 204 };
  }),
  route('PUT', API.shareMemberAssist, async ({ share, req }) => {
    share.setMemberAssist(parseDto(ShareEnabledDto, await readJson(req)).enabled);
    return { status: 204 };
  }),
  route('POST', API.shareMemberAssistOf, async ({ share, params, req }) => {
    share.setMemberAssistOf(params.id ?? '', parseDto(ShareEnabledDto, await readJson(req)).enabled);
    return { status: 204 };
  }),
  route('PUT', API.shareTag, async ({ share, req }) => {
    share.setTag(parseDto(ShareTagDto, await readJson(req)).tag);
    return { status: 204 };
  }),
  route('PUT', API.shareDeviceLink, async ({ share, req }) => {
    share.setDeviceLink(parseDto(ShareDeviceLinkDto, await readJson(req)).url);
    return { status: 204 };
  }),
  route('POST', API.sharePause, async ({ share, params, req }) => {
    share.setPaused(params.id ?? '', parseDto(SharePauseDto, await readJson(req)).paused);
    return { status: 204 };
  }),
  route('PUT', API.shareQuota, async ({ share, params, req }) => {
    share.setQuota(params.id ?? '', parseDto(MemberQuotaDto, await readJson(req)));
    return { status: 204 };
  }),
  route('PUT', API.sharePublished, async ({ share, req }) => {
    share.setPublished(parseDto(SharePublishedDto, await readJson(req)).customIds);
    return { status: 204 };
  }),
  route('POST', API.shareKick, async ({ share, params }) => {
    await share.kick(params.id ?? '');
    return { status: 204 };
  }),

  // 홈 화면 이름이 요청자에 따라 다르므로 공유 캐시에 남기지 않는다.
  route('GET', API.appManifest, ({ share, who }) => ({
    json: appManifest(share.homeNameFor(who)),
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-cache' },
  })),

  route('POST', API.shareJoin, async ({ share, req }) => {
    const { member, session } = await share.join(parseDto(ShareJoinDto, await readJson(req, 4096)), originOf(req));
    return {
      json: { name: member.name },
      headers: { 'set-cookie': memberCookie(session) },
    };
  }),
  // SHARE-004: 중계가 Host를 바꾸므로 Origin으로 정한다.
  route('POST', API.memberPasskeyChallenges, async ({ passkeys, who, req }) => ({
    json: await passkeys.registerOptions(memberOf(who), req.headers.origin),
  })),
  route('POST', API.memberPasskeys, async ({ passkeys, who, req }) => {
    const dto = parseDto(PasskeyResponseDto, await readJson(req, PASSKEY_BODY_MAX));
    return { status: 201, json: await passkeys.register(memberOf(who), dto, req.headers.origin) };
  }),
  route('POST', API.memberSessionChallenges, async ({ passkeys, req }) => ({
    json: await passkeys.loginOptions(req.headers.origin, originOf(req)),
  })),
  route('POST', API.memberSessions, async ({ passkeys, req }) => {
    const dto = parseDto(PasskeyResponseDto, await readJson(req, PASSKEY_BODY_MAX));
    const { member, session } = await passkeys.login(dto, req.headers.origin, originOf(req));
    return { status: 201, json: { name: member.name }, headers: { 'set-cookie': memberCookie(session) } };
  }),
  route('POST', API.memberSalts, async ({ accounts, req }) => ({
    json: await accounts.salts(parseDto(MemberSaltsDto, await readJson(req, 1024)).name, originOf(req)),
  })),
  route('POST', API.memberPasswordSessions, async ({ accounts, req }) => {
    const dto = parseDto(PasswordSigninDto, await readJson(req, 1024));
    const { member, session } = await accounts.signin(dto, originOf(req));
    const { wrapSalt = '', wrappedKey = '' } = member.account ?? {};
    const json: MemberSigninResultDto = { name: member.name, wrapSalt, wrappedKey };
    return { status: 201, json, headers: { 'set-cookie': memberCookie(session) } };
  }),
  route('DELETE', API.memberSessionCurrent, ({ share, who, req }) => {
    share.closeSession(memberOf(who), memberTokenOf(req.headers) ?? '');
    return { status: 204, headers: { 'set-cookie': memberCookie('', '; Max-Age=0') } };
  }),
  route('POST', API.memberLeave, async ({ accounts, share, who, req }) => {
    const member = memberOf(who);
    const { auth, keepOutcomes, keepShared } = parseDto(MemberLeaveDto, await readJson(req, 1024));
    accounts.confirm(member, auth);
    await share.leave(member.id, { keepOutcomes, keepShared });
    return { status: 204, headers: { 'set-cookie': memberCookie('', '; Max-Age=0') } };
  }),
  route('GET', API.memberMe, ({ share, who }) => {
    const json: MemberMeDto = { name: memberOf(who).name, room: share.homeNameFor(who) };
    return { json };
  }),
  route('GET', API.memberAssist, ({ assist, who }) => {
    return { json: assist.memberBrief(memberOf(who).id) };
  }),
  route('POST', API.memberAssistChat, async ({ assist, who, req }) => ({
    sse: await assist.memberChat(await readWire(req, assistChatWire, ASSIST_BODY_MAX), memberOf(who).id),
  })),
  route('GET', API.memberWorkflows, async ({ deps, share, who }) => {
    memberOf(who);
    // 일부 워크플로 실패로 목록 전체가 깨지지 않게 건너뛴다.
    const read = await Promise.allSettled(
      share.workflows().map(async (w) => ({ ...w, options: await memberOptions(deps, w.id) })),
    );
    const json: MemberWorkflowDto[] = read.flatMap((r) =>
      r.status === 'fulfilled' ? [{ ...r.value, exposed: r.value.options.map((o) => o.key) }] : [],
    );
    return { json };
  }),
  route('POST', API.memberRuns, async ({ deps, plan, share, who, req }) => {
    const member = memberOf(who);
    plan.require('share');
    const dto = parseDto(MemberRunDto, await readJson(req, MEMBER_BODY_MAX));
    const jobs = await memberRun(deps, share, member, dto, plan.require);
    return { json: jobs };
  }),
  route('GET', API.memberJobs, ({ deps, who }) => {
    const { jobs } = memberOf(who);
    return { json: jobsFor(deps.store.listJobs(), { kind: 'member', jobs }) };
  }),
  route('GET', API.memberEngines, async ({ deps, who }) => {
    const { jobs } = memberOf(who);
    const engines = await engineStatuses(deps.engines);
    return {
      json: enginesFor(engines, deps.store.listJobs(), deps.store.shareMembers.list(), { kind: 'member', jobs }),
    };
  }),
  route('GET', API.memberJobPreview, ({ deps, who, params }) => {
    const id = params.id ?? '';
    if (!memberOf(who).jobs.includes(id)) throw new HttpError(404, 'no preview', 'request.invalid');
    return previewReply(deps, id);
  }),
  // JOB-005 8: 자기 작업만. 남의 id는 없는 것처럼 404(SHARE-001 8).
  route('POST', API.memberJobCancel, async ({ deps, who, params }) => {
    const id = params.id ?? '';
    if (!memberOf(who).jobs.includes(id)) throw new HttpError(404, 'job not found', 'request.invalid');
    return { json: await cancelJob(deps.store, deps.engines, id) };
  }),
  route('GET', API.memberJobSettings, ({ deps, who, params }) => {
    const id = params.id ?? '';
    const sealed = memberOf(who).jobs.includes(id) ? deps.store.sealed.get(id) : undefined;
    if (!sealed) throw new HttpError(404, 'settings not found', 'asset.notFound');
    return {
      file: Buffer.from(sealed.data, 'base64url'),
      type: 'application/octet-stream',
      cache: 'private, no-store',
    };
  }),
  route('GET', API.memberShelf, ({ deps, who }) => {
    const m = memberOf(who);
    return commitShelf(deps, m, shelfExpire(m.shelf ?? {}, deps.now()));
  }),
  route('POST', API.memberShelfActs, async ({ deps, who, req }) => {
    const m = memberOf(who);
    const dto = parseDto(MemberShelfActDto, await readJson(req, MEMBER_BODY_MAX));
    const owned = ownedBy(deps, m);
    return commitShelf(
      deps,
      m,
      shelfAct(m.shelf ?? {}, dto, (id) => owned.has(id), deps.now()),
    );
  }),
  route('GET', API.memberAssetFile, ({ deps, who, params }) => {
    const id = params.id ?? '';
    const mine = memberOf(who).jobs.some((j) => deps.store.getJob(j)?.assetIds.includes(id));
    const sealed = mine ? deps.store.sealed.get(id) : undefined;
    if (!sealed) throw new HttpError(404, 'asset not found', 'asset.notFound');
    return {
      file: Buffer.from(sealed.data, 'base64url'),
      type: 'application/octet-stream',
      cache: 'private, no-store',
    };
  }),
];
