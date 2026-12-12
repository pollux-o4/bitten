// 로컬 데몬 조립(composition root): 기본값(defaults.ts) → 서비스 → 요청 관문(http/guard.ts) → 라우터·SSE·MCP.
// 라우트는 routes/, 매칭은 http/router.ts가 맡는다.

import { createServer, type Server } from 'node:http';
import { API } from '@bitten/contracts';
import { createAssetService } from './assets.ts';
import { createAssistService } from './assist.ts';
import { createFileBlobStore } from './blob-store.ts';
import { removeEngineOutput } from './comfy-import.ts';
import { withDefaults } from './defaults.ts';
import type { HostDeps } from './deps.ts';
import { streamEvents } from './http/events.ts';
import { admitBrowser, admitHost } from './http/guard.ts';
import { writeError, writeResult } from './http/route.ts';
import { createRouter } from './http/router.ts';
import { cancelJob } from './jobs/reconcile.ts';
import { createMcpTransport } from './mcp/transport.ts';
import { catalogFor } from './model-catalog.ts';
import { createPlanService } from './plan.ts';
import { createRenditions } from './renditions.ts';
import { routes } from './routes/index.ts';
import { createSharePolicy } from './share.ts';
import { createVaultService } from './vault.ts';

export type { HostDeps } from './deps.ts';

const DAY_MS = 86_400_000;

export function createApp(rawDeps: HostDeps): Server {
  const port = () => {
    const addr = server.address();
    return typeof addr === 'object' && addr ? addr.port : undefined;
  };
  const deps = withDefaults(rawDeps, port);

  const router = createRouter(routes);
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
  });
  const plan = createPlanService({
    store: deps.store,
    now: deps.now,
    licenseKey: deps.licenseKey,
    dev: deps.devPlan,
  });
  const renditions = createRenditions();
  const share = createSharePolicy({
    store: deps.store,
    now: deps.now,
    remote: deps.remote,
    ownerLogin: deps.ownerLogin,
    cancel: (id) => cancelJob(deps.store, deps.engines, id),
  });
  void assets.recoverPending().catch((err) => console.error('asset recover failed', err));
  const purgeExpired = () => assets.purgeExpired().catch((err) => console.error('trash purge failed', err));
  void purgeExpired();
  void deps.store.assets.backfill().catch((err) => console.error('asset backfill failed', err));
  const purgeTimer = setInterval(() => void purgeExpired(), DAY_MS);
  purgeTimer.unref();
  const catalog = catalogFor(deps.engines, deps.modelDirs, deps.now);
  for (const saved of [...deps.store.engines.list()].reverse()) {
    if (!deps.engines.get(saved.id)) {
      deps.engines.put(deps.createEngine({ id: saved.id, label: saved.label, url: saved.url }));
    }
  }

  const serveMcp = createMcpTransport({ token: deps.mcpToken, selfBase: () => `http://127.0.0.1:${port() ?? 0}` });

  const server = createServer(async (req, res) => {
    const url = admitHost(req, res);
    if (!url) return;
    if (url.pathname === API.mcp) {
      if (plan.get().locked.includes('mcp')) {
        res.writeHead(402, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'plan.proRequired' }));
        return;
      }
      return serveMcp(req, res);
    }
    if (!admitBrowser(req, res)) return;
    const path = url.pathname;
    let who: Awaited<ReturnType<typeof share.identify>>;
    try {
      // SHARE-001 8: 라우트보다 먼저, 참여자는 허용 목록 안에서만.
      who = await share.identify(req);
      share.admit(who, req.method ?? 'GET', path);
    } catch (err) {
      return writeError(res, err);
    }
    if (req.method === 'GET' && path === API.events) return streamEvents(deps.store, assets, res);
    const match = router.match(req.method ?? 'GET', path);
    if (!match) {
      res.writeHead(404).end();
      return;
    }
    try {
      const result = await match.route.handler({
        deps,
        assets,
        assist,
        renditions,
        vault,
        plan,
        catalog,
        share,
        who,
        url,
        params: match.params,
        req,
      });
      await writeResult(res, result);
    } catch (err) {
      if (!res.headersSent) writeError(res, err);
    }
  });
  server.on('close', () => clearInterval(purgeTimer));

  return server;
}
