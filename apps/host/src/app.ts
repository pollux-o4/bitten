// 로컬 데몬 조립(composition root): 의존성 기본값을 채우고 보안 가드 → 라우터 → 라우트 모듈로 요청을 넘긴다.
// 라우트는 routes/, 매칭은 http/router.ts, 요청 보안은 http/guard.ts가 맡는다.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { freemem, totalmem } from 'node:os';
import { createComfyHttp } from '@bitten/comfy';
import { API } from '@bitten/contracts';
import { type AssetService, createAssetService } from './assets.ts';
import { createAssistService } from './assist.ts';
import { openAiCompatible } from './assist-llm.ts';
import { createFileBlobStore } from './blob-store.ts';
import { removeEngineOutput } from './comfy-import.ts';
import type { HostDeps } from './deps.ts';
import { discoverEngines } from './discover.ts';
import { defaultLookup } from './engine-url.ts';
import { HttpError } from './errors.ts';
import { ALLOWED_HOST, applyCors, isAllowedOrigin, isDirectLoopback, SAFE_METHODS } from './http/guard.ts';
import { readJson, writeError, writeResult } from './http/route.ts';
import { createRouter } from './http/router.ts';
import { toJobDto } from './jobs/record.ts';
import { authorizeMcp } from './mcp/auth.ts';
import { createMcpHandler, isSupportedVersion } from './mcp/handler.ts';
import { catalogFor } from './model-catalog.ts';
import { createModelDownloads } from './model-download.ts';
import { createHttpTemplateSource } from './official-source.ts';
import { createTailscaleProbe } from './remote.ts';
import { createRenditions } from './renditions.ts';
import { routes } from './routes/index.ts';
import { createNodeSpaceProbe, LOW_SPACE_BYTES } from './space.ts';
import type { Store } from './store.ts';
import { createVaultService, type VaultService } from './vault.ts';

export type { HostDeps } from './deps.ts';

/** JOB-002: 작업 목록 및 자산 변경을 SSE로 보낸다. 연결 즉시 jobs를 한 번, 이후 바뀔 때마다(한 틱에 여러 번 바뀌면 한 번으로 묶는다). */
/** 한 틱 안의 여러 알림을 한 번으로 묶는다(다음 setImmediate에 한 번). */
function coalesce(fn: () => void): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    setImmediate(() => {
      pending = false;
      fn();
    });
  };
}

function streamJobs(store: Store, assets: AssetService, res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  const send = () => res.write(`event: jobs\ndata: ${JSON.stringify(store.listJobs().map(toJobDto))}\n\n`);
  const off = store.subscribe(coalesce(send));
  const offAssets = assets.subscribe(coalesce(() => res.write('event: assets\ndata: \n\n')));
  // 프록시가 유휴 연결을 끊지 않도록 주석 줄로 깨운다.
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  res.on('close', () => {
    off();
    offAssets();
    clearInterval(ping);
  });
  send();
}

export function createApp(rawDeps: HostDeps): Server {
  const spaceProbe = rawDeps.spaceProbe ?? createNodeSpaceProbe('.');
  const deps: Required<HostDeps> = {
    engines: rawDeps.engines,
    store: rawDeps.store,
    now: rawDeps.now ?? Date.now,
    modelDirs: rawDeps.modelDirs ?? {},
    outputDirs: rawDeps.outputDirs ?? [],
    memory: rawDeps.memory ?? (() => ({ total: totalmem(), free: freemem() })),
    random: rawDeps.random ?? Math.random,
    createEngine:
      rawDeps.createEngine ?? ((cfg) => createComfyHttp({ id: cfg.id, label: cfg.label, baseUrl: cfg.url })),
    discover: rawDeps.discover ?? ((known) => discoverEngines({ fetch, known })),
    fixedUrls: rawDeps.fixedUrls ?? [],
    mcpToken: rawDeps.mcpToken ?? '',
    lookup: rawDeps.lookup ?? defaultLookup,
    templateSourceFor:
      rawDeps.templateSourceFor ?? ((id) => createHttpTemplateSource(rawDeps.store.engines.get(id)?.url ?? '')),
    selfPort: () => {
      const addr = server.address();
      return typeof addr === 'object' && addr ? addr.port : undefined;
    },
    vaultDir: rawDeps.vaultDir ?? '',
    vault: rawDeps.vault as VaultService,
    spaceProbe,
    lowSpaceBytes: rawDeps.lowSpaceBytes ?? LOW_SPACE_BYTES,
    remote: rawDeps.remote ?? createTailscaleProbe(),
    modelDownloads:
      rawDeps.modelDownloads ??
      createModelDownloads({
        probe: spaceProbe,
        folderOf: async (id, dir) => (await rawDeps.engines.get(id)?.folderPaths())?.[dir]?.[0],
      }),
    assistLlm: rawDeps.assistLlm ?? ((conn) => openAiCompatible(conn, fetch)),
  };

  const fixedEngines = [...rawDeps.engines.list()];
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
  const renditions = createRenditions();
  void assets.recoverPending().catch((err) => console.error('asset recover failed', err));
  const purgeExpired = () => assets.purgeExpired().catch((err) => console.error('trash purge failed', err));
  void purgeExpired();
  void deps.store.assets.backfill().catch((err) => console.error('asset backfill failed', err));
  const purgeTimer = setInterval(() => void purgeExpired(), 86_400_000);
  purgeTimer.unref();
  const catalog = catalogFor(deps.engines, deps.modelDirs, deps.now);
  const fixedIds = new Set(fixedEngines.map((e) => e.id));
  for (const saved of [...deps.store.engines.list()].reverse()) {
    if (!deps.engines.get(saved.id)) {
      deps.engines.put(deps.createEngine({ id: saved.id, label: saved.label, url: saved.url }));
    }
  }

  // MCP-001: 도구는 같은 host 라우트를 HTTP로 부른다(검증·오류 판정을 다시 구현하지 않는다).
  const selfBase = () => {
    const addr = server.address();
    return `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  };
  const mcp = createMcpHandler({
    version: '0.0.0',
    call: async (method, path, body) => {
      const init: RequestInit =
        body === undefined
          ? { method }
          : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
      const res = await fetch(`${selfBase()}${path}`, init);
      const text = await res.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { text };
      }
      return { status: res.status, json };
    },
  });

  const server = createServer(async (req, res) => {
    let reqPath: string;
    try {
      reqPath = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      res.writeHead(400).end();
      return;
    }
    // DNS 리바인딩: Host가 루프백·tailnet 이름이 아니면 거부한다.
    if (!ALLOWED_HOST.test(req.headers.host ?? '')) {
      res.writeHead(421).end();
      return;
    }
    if (reqPath === API.mcp) return serveMcp(req, res);
    applyCors(req, res);
    // CSRF: 상태를 바꾸는 요청은 허용 목록 밖 Origin을 거부한다.
    const origin = req.headers.origin;
    if (origin && !SAFE_METHODS.has(req.method ?? 'GET') && !isAllowedOrigin(origin)) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    if (req.method === 'GET' && path === API.events) return streamJobs(deps.store, assets, res);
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
        fixedEngines,
        fixedIds,
        catalog,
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

  /** MCP-001: 브라우저 요청(Origin 있음)은 거부한다 — 웹 페이지가 loopback MCP를 부르는 우회를 막는다. */
  async function serveMcp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (status: number, body?: unknown) => {
      if (body === undefined) res.writeHead(status).end();
      else res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    };
    try {
      if (req.method !== 'POST') {
        res.writeHead(405, { allow: 'POST' }).end();
        return;
      }
      const remote = isDirectLoopback(req) ? req.socket.remoteAddress : undefined;
      const auth = req.headers.origin
        ? 403
        : authorizeMcp({
            ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}),
            ...(remote ? { remoteAddress: remote } : {}),
            ...(deps.mcpToken ? { token: deps.mcpToken } : {}),
          });
      if (auth !== 200) return send(auth);
      const accept = req.headers.accept ?? '*/*';
      if (!/application\/json|\*\/\*|application\/\*/.test(accept)) return send(406);
      const version = req.headers['mcp-protocol-version'];
      if (typeof version === 'string' && !isSupportedVersion(version)) {
        return send(400, {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Unsupported protocol version' },
        });
      }
      let message: unknown;
      try {
        message = await readJson(req);
      } catch (err) {
        if (err instanceof HttpError && err.status === 413) return send(413);
        return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
      const reply = await mcp(message);
      if (reply === undefined) send(202);
      else send(200, reply);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) send(500);
    }
  }

  return server;
}
