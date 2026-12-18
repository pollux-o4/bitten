// SHARE-018: 방 연결·위임 실행·참여자 일꾼 라우트(참여자 일꾼은 501 스텁 유지).
import {
  API,
  LinkInviteCreateDto,
  LinkJoinDto,
  LinkOwnerRunDto,
  LinkQuotaDto,
  LinkRequestDto,
  type LinkResourceDto,
  LinkRunDto,
  LinkSettingsDto,
  type LinkWorkflowDto,
  SharePublishedDto,
} from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import {
  cancelLinkJob,
  deleteLinkJobResult,
  getLinkJob,
  getLinkJobResult,
  getLinkJobResultPart,
  linkResources,
  listLinkWorkflows,
  setLinkPublished,
  setLinkQuota,
  startLinkRun,
} from '../link-exec.ts';
import { fetchLinkList, startOwnerLinkRun } from '../link-poller.ts';
import { engineStatuses } from './system.ts';

const notImplemented = () => {
  throw new HttpError(501, 'not implemented', 'link.notImplemented');
};

function requirePeer(ctx: Parameters<Route['handler']>[0]) {
  if (ctx.linkInbound?.kind !== 'peer') throw new HttpError(401, 'unknown room', 'link.unknownRoom');
  return ctx.linkInbound.link;
}

function parseRawJson(raw: Uint8Array | undefined): unknown {
  try {
    return JSON.parse(Buffer.from(raw ?? new Uint8Array()).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid json', 'request.invalid');
  }
}

export const linkRoutes: Route[] = [
  route('GET', API.shareLinks, async ({ link }) => ({ json: await link.listLinks() })),
  route('POST', API.shareLinkInvites, async ({ link, req }) => {
    const body = await readJson(req).catch(() => ({}));
    const dto = parseDto(LinkInviteCreateDto, body ?? {});
    return { status: 201, json: await link.createInvite(dto.ttlMin) };
  }),
  route('POST', API.shareLinks, async ({ link, req }) => {
    const dto = parseDto(LinkJoinDto, await readJson(req));
    return { status: 201, json: await link.joinLink(dto.code) };
  }),
  route('PUT', API.shareLinkApproval, async ({ link, params }) => ({
    json: await link.approveLink(params.id ?? ''),
  })),
  route('PATCH', API.shareLink, async ({ link, params, req }) => {
    const dto = parseDto(LinkSettingsDto, await readJson(req));
    return { json: await link.patchLink(params.id ?? '', dto) };
  }),
  route('DELETE', API.shareLink, async ({ link, params }) => {
    await link.deleteLink(params.id ?? '');
    return { status: 204 };
  }),
  route('PUT', API.shareLinkQuota, async ({ deps, params, req }) => {
    const dto = parseDto(LinkQuotaDto, await readJson(req));
    setLinkQuota(deps.store, params.id ?? '', dto);
    return { status: 204 };
  }),
  route('PUT', API.shareLinkPublished, async ({ deps, share, params, req }) => {
    const dto = parseDto(SharePublishedDto, await readJson(req));
    setLinkPublished(deps.store, share, params.id ?? '', dto.customIds);
    return { status: 204 };
  }),
  route('GET', API.shareLinkWorkflows, async ({ deps, link, params }) => ({
    json: await fetchLinkList<LinkWorkflowDto>(deps.store, link, params.id ?? '', API.linkWorkflows),
  })),
  // HOST-007: 연결된 방 GPU를 내 자원 옆에
  route('GET', API.shareLinkResources, async ({ deps, link, params }) => ({
    json: await fetchLinkList<LinkResourceDto>(deps.store, link, params.id ?? '', API.linkResources),
  })),
  route('POST', API.shareLinkRuns, async ({ deps, link, params, req }) => {
    const dto = parseDto(LinkOwnerRunDto, await readJson(req));
    return {
      status: 202,
      json: await startOwnerLinkRun({ store: deps.store, link, linkId: params.id ?? '', dto, now: deps.now }),
    };
  }),

  route('POST', API.linkRequests, async ({ link, rawBody }) => {
    const dto = parseDto(LinkRequestDto, parseRawJson(rawBody));
    return { status: 202, json: await link.handleRequest(dto) };
  }),
  route('GET', API.linkRequest, async (ctx) => ({
    json: await ctx.link.getRequestStatus(requirePeer(ctx), ctx.params.id ?? ''),
  })),
  route('DELETE', API.linkConnection, async (ctx) => {
    await ctx.link.handleDisconnect(requirePeer(ctx));
    return { status: 204 };
  }),
  route('GET', API.linkWorkflows, (ctx) => ({
    json: listLinkWorkflows(ctx.deps.store, ctx.share, requirePeer(ctx)),
  })),
  route('GET', API.linkResources, async (ctx) => {
    requirePeer(ctx);
    return { json: linkResources(await engineStatuses(ctx.deps.engines)) };
  }),
  route('POST', API.linkRuns, async (ctx) => {
    const dto = parseDto(LinkRunDto, parseRawJson(ctx.rawBody));
    const job = await startLinkRun(ctx.deps, ctx.share, requirePeer(ctx), dto, (f) => ctx.plan.require(f));
    return { status: 202, json: job };
  }),
  route('GET', API.linkJob, (ctx) => ({
    json: getLinkJob(ctx.deps.store, requirePeer(ctx), ctx.params.id ?? '', ctx.deps.now()),
  })),
  route('POST', API.linkJobCancel, async (ctx) => {
    await cancelLinkJob(
      ctx.deps.store,
      (id) => cancelJob(ctx.deps.store, ctx.deps.engines, id),
      requirePeer(ctx),
      ctx.params.id ?? '',
    );
    return { status: 204 };
  }),
  route('GET', API.linkJobResult, async (ctx) => ({
    json: await getLinkJobResult(ctx.deps.store, requirePeer(ctx), ctx.params.id ?? '', ctx.deps.now()),
  })),
  route('DELETE', API.linkJobResult, (ctx) => {
    deleteLinkJobResult(ctx.deps.store, requirePeer(ctx), ctx.params.id ?? '');
    return { status: 204 };
  }),
  route('GET', API.linkJobResultPart, (ctx) => ({
    file: getLinkJobResultPart(
      ctx.deps.store,
      requirePeer(ctx),
      ctx.params.id ?? '',
      Number(ctx.params.n),
      ctx.deps.now(),
    ),
    type: 'application/octet-stream',
    cache: 'no-store',
  })),
];
