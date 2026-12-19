// 로컬 데몬 조립(composition root): 기본값(defaults.ts) → 서비스 → 요청 관문(http/guard.ts) → 라우터·SSE·MCP.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { API, MEMBER_BODY_MAX } from '@bitten/contracts';
import { LinkPolicy } from '@bitten/domain';
import { createAssetService } from './assets.ts';
import { createAssistService } from './assist.ts';
import { createFileBlobStore } from './blob-store.ts';
import { removeEngineOutput } from './comfy-import.ts';
import { withDefaults } from './defaults.ts';
import type { HostDeps } from './deps.ts';
import { streamEvents } from './http/events.ts';
import { admitBrowser, admitHost } from './http/guard.ts';
import { readBytes, writeError, writeResult } from './http/route.ts';
import { createRouter } from './http/router.ts';
import { createStaticHandler } from './http/static.ts';
import { cancelJob } from './jobs/reconcile.ts';
import { createLinkPoller } from './link-poller.ts';
import { createLinkService, type LinkInbound } from './link-service.ts';
import { createMcpTransport } from './mcp/transport.ts';
import { createMemberPasskeys } from './member-passkey.ts';
import { webauthn } from './member-passkey-webauthn.ts';
import { removeMemberWorkersForMember } from './member-worker.ts';
import { catalogFor } from './model-catalog.ts';
import { createOwnerPairing, ownerTokenOf } from './owner-pairing.ts';
import { createPlanService } from './plan.ts';
import { repairAllPrompts } from './prompt-repair-run.ts';
import { createNotifier, withNotify } from './push/notifier.ts';
import { createRenditions } from './renditions.ts';
import { routes } from './routes/index.ts';
import { createSharePolicy } from './share.ts';
import { createMemberAccounts } from './share-account.ts';
import { createSharedGallery } from './shared-gallery.ts';
import { createVaultService } from './vault.ts';
import { refreshWorkerTokens } from './worker-tokens.ts';

export type { HostDeps } from './deps.ts';

const DAY_MS = 86_400_000;

export function createApp(rawDeps: HostDeps): Server {
  const port = () => {
    const addr = server.address();
    return typeof addr === 'object' && addr ? addr.port : undefined;
  };
  const deps = withDefaults(rawDeps, port);
  const notifier = createNotifier({ store: deps.store, push: deps.push, now: deps.now });
  const store = withNotify(deps.store, notifier);
  const appDeps = { ...deps, store };

  const router = createRouter(routes);
  const serveStatic = rawDeps.webDir ? createStaticHandler(rawDeps.webDir) : undefined;
  const vault =
    rawDeps.vault ??
    createVaultService({
      store: deps.store,
      ...(rawDeps.vaultDir ? { blobs: createFileBlobStore(rawDeps.vaultDir, { ext: '.bin' }) } : {}),
      now: deps.now,
    });
  const assets = createAssetService({
    store: deps.store,
    vault,
    now: deps.now,
    spaceProbe: deps.spaceProbe,
    removeOriginal: (asset) => removeEngineOutput(asset, deps.outputDirs),
  });
  const assist = createAssistService({
    store: deps.store,
    llm: deps.assistLlm,
    now: deps.now,
    readAsset: async (id) => (await assets.open(id)).read(),
    memberAllowed: (member) => share.memberAssist(member), // 호출 때 읽는다(share는 아래에서 만든다)
  });
  const plan = createPlanService({
    store: deps.store,
    now: deps.now,
    licenseKey: deps.licenseKey,
    dev: deps.devPlan,
  });
  const renditions = createRenditions();
  const pairing = createOwnerPairing({
    now: deps.now,
    random: (n) => crypto.getRandomValues(new Uint8Array(n)),
    tokens: {
      has: (h) => !!deps.store.ownerDevices.get(h),
      add: (h) => deps.store.ownerDevices.save({ id: h, createdAt: deps.now() }),
      clear: () => {
        for (const id of deps.store.ownerDevices.ids()) deps.store.ownerDevices.remove(id);
      },
    },
  });
  const share = createSharePolicy({
    store: deps.store,
    now: deps.now,
    remote: deps.remote,
    ownerLogin: deps.ownerLogin,
    cancel: (id) => cancelJob(deps.store, deps.engines, id),
    onRetire: (memberId) => removeMemberWorkersForMember(deps, memberId),
  });
  const passkeys = createMemberPasskeys({ store: deps.store, now: deps.now, crypto: webauthn, share });
  const accounts = createMemberAccounts({ now: deps.now, share });
  const gallery = createSharedGallery({ store, now: deps.now, plan, note: share.note });
  const link = createLinkService({
    store: deps.store,
    now: deps.now,
    remote: deps.remote,
    roomKey: deps.roomKey,
    transport: deps.linkTransport,
    share,
    cancel: (id) => cancelJob(deps.store, deps.engines, id),
  });
  const linkPoller = createLinkPoller({ store: deps.store, link, now: deps.now });
  const linkTimer = setInterval(
    () => void linkPoller.tick().catch((err) => console.error('link poll failed', err)),
    5_000,
  );
  linkTimer.unref();
  void assets.recoverPending().catch((err) => console.error('asset recover failed', err));
  const purgeExpired = () => assets.purgeExpired().catch((err) => console.error('trash purge failed', err));
  void purgeExpired();
  void deps.store.assets.backfill().catch((err) => console.error('asset backfill failed', err));
  // 요청 글을 먼저 고친 뒤 실제 글을 채운다(실제 글이 요청과 같은지 비교하므로)
  void repairAllPrompts(deps.store.assets, deps.store, deps.engines).catch((err) =>
    console.error('prompt repair failed', err),
  );
  const purgeTimer = setInterval(() => void purgeExpired(), DAY_MS);
  purgeTimer.unref();
  const catalog = catalogFor(deps.engines, deps.modelDirs, deps.now);
  for (const saved of [...deps.store.engines.list()].reverse()) {
    if (!deps.engines.get(saved.id)) {
      deps.engines.put(deps.createEngine(saved));
    }
  }
  refreshWorkerTokens(deps);

  const mcp = createMcpTransport({
    token: deps.mcpToken,
    selfBase: () => `http://127.0.0.1:${port() ?? 0}`,
    now: deps.now,
  });

  type Who = Awaited<ReturnType<typeof share.identify>>;

  // MCP는 브라우저 검사 대신 토큰으로 막고, Pro 잠금이면 402.
  const serveMcpGated = (req: IncomingMessage, res: ServerResponse) => {
    if (plan.get().locked.includes('mcp')) {
      res.writeHead(402, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'plan.proRequired' }));
      return;
    }
    return mcp.serve(req, res);
  };

  // SHARE-001 8: 라우트보다 먼저, 참여자는 허용 목록 안에서만. 거절이면 응답을 쓰고 undefined.
  const identify = async (req: IncomingMessage, res: ServerResponse, path: string): Promise<Who | undefined> => {
    try {
      const token = ownerTokenOf(req.headers);
      const who: Who = token && pairing.verify(token) ? { kind: 'owner' } : await share.identify(req, path);
      share.admit(who, path);
      return who;
    } catch (err) {
      writeError(res, err);
      return undefined;
    }
  };

  const dispatch = async (
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    who: Who,
    linkInbound?: LinkInbound,
    rawBody?: Uint8Array,
  ) => {
    const match = router.match(req.method ?? 'GET', url.pathname);
    if (!match) {
      if (serveStatic && (await serveStatic(req, res, url.pathname))) return;
      res.writeHead(404).end();
      return;
    }
    try {
      const ctx = {
        deps: appDeps,
        assets,
        assist,
        renditions,
        vault,
        plan,
        catalog,
        share,
        passkeys,
        accounts,
        pairing,
        mcpStatus: mcp.status,
        gallery,
        link,
        linkInbound,
        rawBody,
        who,
        url,
        params: match.params,
        req,
      };
      await writeResult(res, await match.route.handler(ctx), req);
    } catch (err) {
      if (!res.headersSent) writeError(res, err);
    }
  };

  const serveLinkRequest = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
    try {
      const rawBody = await readBytes(req, MEMBER_BODY_MAX);
      const linkInbound = await link.verifyInbound(req, url, rawBody);
      return dispatch(req, res, url, { kind: 'guest' }, linkInbound, rawBody);
    } catch (err) {
      if (!res.headersSent) writeError(res, err);
    }
  };

  const serveBrowserRequest = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
    if (!admitBrowser(req, res)) return;
    const shell = req.method === 'GET' && !url.pathname.startsWith('/api/');
    if (shell && serveStatic && (await serveStatic(req, res, url.pathname))) return;
    const who = await identify(req, res, url.pathname);
    if (who === undefined) return;
    if (req.method === 'GET' && url.pathname === API.events) return streamEvents(deps.store, assets, res);
    return dispatch(req, res, url, who);
  };

  const server = createServer(async (req, res) => {
    const url = admitHost(req, res);
    if (!url) return;
    if (url.pathname === API.mcp) return serveMcpGated(req, res);
    if (LinkPolicy.isLinkPath(url.pathname)) return serveLinkRequest(req, res, url);
    if ('x-bitten-room' in req.headers) {
      res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'link.forbidden' }));
      return;
    }
    return serveBrowserRequest(req, res, url);
  });
  server.on('close', () => {
    clearInterval(purgeTimer);
    clearInterval(linkTimer);
  });

  return server;
}
