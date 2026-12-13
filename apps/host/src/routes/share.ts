// SHARE-001: 함께 쓰기 라우트. 판정은 참여자 정책(share.ts)이, 실행은 커스텀 실행(CUS-001)이 맡는다.

import {
  API,
  appManifest,
  GuestNodeSetDto,
  MEMBER_BODY_MAX,
  MemberRunDto,
  MemberSaltsDto,
  type MemberSigninResultDto,
  PASSKEY_BODY_MAX,
  PasskeyResponseDto,
  PasswordSigninDto,
  ShareEnabledDto,
  ShareJoinDto,
  SharePauseDto,
  SharePublishedDto,
  ShareTagDto,
} from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { toJobDto } from '../jobs/record.ts';
import { MEMBER_COOKIE, memberTokenOf, originOf, type Who } from '../share-access.ts';
import type { MemberRecord } from '../share-records.ts';
import { runCustom } from '../workflow-run.ts';

const memberCookie = (session: string, extra = '') =>
  `${MEMBER_COOKIE}=${session}; HttpOnly; Secure; SameSite=Strict; Path=/${extra}`;

const memberOf = (who: Who): MemberRecord => {
  if (who.kind !== 'member') throw new HttpError(401, 'member session required', 'share.memberOnly');
  return who.member;
};

export const shareRoutes: Route[] = [
  // 제공자
  route('GET', API.share, async ({ share }) => ({ json: await share.state() })),
  route('POST', API.shareInvites, async ({ plan, share }) => {
    plan.require('share'); // LIC-003 2
    return { json: await share.invite() };
  }),
  route('PUT', API.shareEnabled, async ({ share, req }) => {
    share.setEnabled(parseDto(ShareEnabledDto, await readJson(req)).enabled);
    return { status: 204 };
  }),
  route('PUT', API.shareTag, async ({ share, req }) => {
    share.setTag(parseDto(ShareTagDto, await readJson(req)).tag);
    return { status: 204 };
  }),
  route('GET', API.shareGuestNode, ({ guestNode }) => ({ json: guestNode.state() })),
  route('PUT', API.shareGuestNode, async ({ guestNode, req }) => {
    guestNode.set(parseDto(GuestNodeSetDto, await readJson(req)).on);
    return { status: 204 };
  }),
  route('POST', API.sharePause, async ({ share, params, req }) => {
    share.setPaused(params.id ?? '', parseDto(SharePauseDto, await readJson(req)).paused);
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

  // 누구나: 홈 화면 이름이 요청한 사람에 따라 다르므로 공유 캐시에 남기지 않는다.
  route('GET', API.appManifest, ({ share, who }) => ({
    json: appManifest(share.homeNameFor(who)),
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-cache' },
  })),

  // 참여자
  route('POST', API.shareJoin, async ({ share, req }) => {
    const { member, session } = await share.join(parseDto(ShareJoinDto, await readJson(req, 4096)), originOf(req));
    return {
      json: { name: member.name },
      headers: { 'set-cookie': memberCookie(session) },
    };
  }),
  // SHARE-004: 방 안 패스키. 주소는 브라우저 Origin으로 정한다(중계가 Host를 바꾼다).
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
  // SHARE-005: 닉네임·비밀번호 로그인. 판정은 계정(share-account.ts), 라우트는 파싱·호출·응답만.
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
  route('GET', API.memberMe, ({ who }) => ({ json: { name: memberOf(who).name } })),
  route('GET', API.memberWorkflows, ({ share, who }) => {
    memberOf(who);
    return { json: share.workflows() };
  }),
  route('POST', API.memberRuns, async ({ deps, plan, share, who, req }) => {
    const member = memberOf(who);
    plan.require('share'); // LIC-003 2: 참여자의 새 생성은 실행이라 잠근다. 로그인·조회·나가기는 그대로.
    const dto = parseDto(MemberRunDto, await readJson(req, MEMBER_BODY_MAX));
    await share.checkRun(member, dto, (id) => deps.store.getJob(id)?.status);
    const jobs = await runCustom(deps, dto.workflowId, { values: dto.values }, plan.require);
    share.recordRun(
      member,
      dto.workflowId,
      jobs.map((j) => j.id),
    );
    return { json: jobs };
  }),
  // 8: 참여자 범위 조회. 남의 작업·결과는 없는 것처럼(404).
  route('GET', API.memberJobs, ({ deps, who }) => {
    const mine = new Set(memberOf(who).jobs);
    return {
      json: deps.store
        .listJobs()
        .filter((j) => mine.has(j.id))
        .map(toJobDto),
    };
  }),
  route('GET', API.memberAssetFile, async ({ deps, assets, renditions, who, params }) => {
    const mine = memberOf(who).jobs.some((id) => deps.store.getJob(id)?.assetIds.includes(params.id ?? ''));
    if (!mine) throw new HttpError(404, 'asset not found', 'asset.notFound');
    // 요청을 넘기지 않는다: 비밀 폴더 잠금 해제는 제공자 세션 것이라 참여자에게 이어지지 않는다.
    const { etag, read } = await assets.open(params.id ?? '');
    const { bytes: file, type } = await renditions.original.render(read, etag);
    return { file, type, cache: 'private, no-store' };
  }),
];
