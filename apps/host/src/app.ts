// 로컬 데몬 HTTP 경계. 라우트 표로 세그먼트를 매칭하고 valibot으로 입력을 검증한다.

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { freemem, totalmem } from 'node:os';
import { createComfyHttp, MODEL_PRESETS as PRESET_FILES } from '@bitten/comfy';
import {
  CreateCustomDto,
  CreateEditDto,
  CreateEngineDto,
  CreateJobDto,
  type EngineConfigDto,
  type HealthDto,
  type ModelDto,
  PatchAssetDto,
  PatchCustomDto,
  PatchEngineDto,
  PatchWorkflowDto,
  RunDto,
  SaveLayoutDto,
  type UploadDto,
} from '@bitten/contracts';
import { type ComfyPort, toGB } from '@bitten/domain';
import * as v from 'valibot';
import { imageInfo } from './image.ts';
import {
  cancelJob,
  HttpError,
  MODEL_PRESETS,
  submitEdits,
  submitJobs,
  TASK_LIST,
  toAssetDto,
  toJobDto,
  UPLOAD_PREFIX,
} from './jobs.ts';
import { readStorage } from './storage.ts';
import type { EngineRecord, Store } from './store.ts';
import {
  arrangeWorkflow,
  createCustom,
  duplicateWorkflow,
  getWorkflowDetail,
  importWorkflow,
  listWorkflows,
  patchCustom,
  patchWorkflow,
  removeCustom,
  removeWorkflow,
  runCustom,
  runWorkflow,
  saveWorkflowLayout,
} from './workflows.ts';

export interface HostDeps {
  engines: ComfyPort[];
  store: Store;
  /** HOST-003: 엔진 id → ComfyUI models 폴더. */
  modelDirs?: Record<string, string>;
  /** HOST-001: 시스템 메모리(바이트). 테스트가 바꿔 끼운다. */
  memory?: () => { total: number; free: number };
  now?: () => number;
  random?: () => number;
  /** HOST-001: 동적 엔진 생성기. 테스트가 가짜 ComfyPort로 바꾼다. */
  createEngine?: (cfg: { id: string; label: string; url: string }) => ComfyPort;
}

type Params = Record<string, string>;
type RouteResult =
  | { status?: number; json: unknown }
  | { file: Uint8Array; type: string; cache: string }
  | { status: 204 };

// 결과 파일은 id별로 불변이라 길게 캐시하고, 미리보기는 계속 바뀌므로 캐시하지 않는다.
const IMMUTABLE = 'private, max-age=31536000, immutable';

interface Route {
  method: string;
  segments: string[];
  handler: (ctx: {
    deps: Required<HostDeps>;
    fixedEngines: readonly ComfyPort[];
    fixedIds: ReadonlySet<string>;
    params: Params;
    req: IncomingMessage;
  }) => Promise<RouteResult> | RouteResult;
}

function route(method: string, path: string, handler: Route['handler']): Route {
  return { method, segments: path.split('/').filter(Boolean), handler };
}

const MAX_UPLOAD = 20 * 1024 * 1024;

async function readBytes(req: IncomingMessage, limit: number): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, 'too large');
    chunks.push(chunk as Buffer);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

const MAX_JSON = 1024 * 1024;
/** WF-002: 큰 워크플로도 받는다. */
const MAX_WORKFLOW = 8 * 1024 * 1024;

async function readJson(req: IncomingMessage, limit = MAX_JSON): Promise<unknown> {
  const bytes = await readBytes(req, limit);
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid json');
  }
}

function parseDto<TSchema extends v.GenericSchema>(schema: TSchema, data: unknown): v.InferOutput<TSchema> {
  const res = v.safeParse(schema, data);
  if (!res.success) {
    throw new HttpError(400, res.issues.map((i) => i.message).join(', '));
  }
  return res.output;
}

function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

function requireManagedEngine(store: Store, fixedIds: ReadonlySet<string>, id: string): EngineRecord {
  if (fixedIds.has(id)) throw new HttpError(400, 'cannot modify unmanaged engine');
  const existing = store.engines.get(id);
  if (!existing) throw new HttpError(404, 'engine not found');
  return existing;
}

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const ORIGIN_PATTERNS = [
  /^http:\/\/localhost(?::\d{1,5})?$/,
  /^http:\/\/127\.0\.0\.1(?::\d{1,5})?$/,
  new RegExp(`^http:\\/\\/100\\.${OCTET}\\.${OCTET}\\.${OCTET}(?::\\d{1,5})?$`),
  /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d{1,5})?$/i,
];

function isAllowedOrigin(origin: string): boolean {
  return ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function applyCors(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('vary', 'Origin');
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
  }
}

const routes: Route[] = [
  route('GET', '/api/engines', ({ deps, fixedEngines, fixedIds }) => {
    const fixed: EngineConfigDto[] = fixedEngines.map((e) => ({
      id: e.id,
      label: e.label,
      url: '',
      managed: false,
    }));
    const managed: EngineConfigDto[] = [...deps.store.engines.list()]
      .reverse()
      .filter((e) => !fixedIds.has(e.id))
      .map((e) => ({ id: e.id, label: e.label, url: e.url, managed: true }));
    return { json: [...fixed, ...managed] };
  }),

  route('POST', '/api/engines', async ({ deps, req }) => {
    const dto = parseDto(CreateEngineDto, await readJson(req));
    const url = normalizeUrl(dto.url);
    const id = `eng-${randomUUID().slice(0, 8)}`;
    const record: EngineRecord = { id, label: dto.label, url, createdAt: deps.now() };
    deps.store.engines.save(record);
    deps.engines.push(deps.createEngine({ id, label: dto.label, url }));
    const body: EngineConfigDto = { id, label: dto.label, url, managed: true };
    return { status: 201, json: body };
  }),

  route('PATCH', '/api/engines/:id', async ({ deps, fixedIds, params, req }) => {
    const id = params.id ?? '';
    const existing = requireManagedEngine(deps.store, fixedIds, id);
    const dto = parseDto(PatchEngineDto, await readJson(req));
    const label = dto.label ?? existing.label;
    const url = dto.url !== undefined ? normalizeUrl(dto.url) : existing.url;
    deps.store.engines.save({ ...existing, label, url });
    const nextPort = deps.createEngine({ id, label, url });
    const idx = deps.engines.findIndex((e) => e.id === id);
    if (idx >= 0) deps.engines[idx] = nextPort;
    else deps.engines.push(nextPort);
    const body: EngineConfigDto = { id, label, url, managed: true };
    return { json: body };
  }),

  route('DELETE', '/api/engines/:id', ({ deps, fixedIds, params }) => {
    const id = params.id ?? '';
    requireManagedEngine(deps.store, fixedIds, id);
    deps.store.engines.remove(id);
    const idx = deps.engines.findIndex((e) => e.id === id);
    if (idx >= 0) deps.engines.splice(idx, 1);
    return { status: 204 };
  }),

  route('GET', '/api/health', async ({ deps }) => {
    const engines = await Promise.all(
      deps.engines.map(async (e) => {
        try {
          const h = await e.health();
          return { id: e.id, label: e.label, ...h };
        } catch {
          return { id: e.id, label: e.label, state: 'down' as const, queue: 0 };
        }
      }),
    );
    const { total, free } = deps.memory();
    const ram = { used: toGB(total - free), total: toGB(total) };
    const body: HealthDto = { ok: engines.some((e) => e.state === 'up'), engines, ram };
    return { json: body };
  }),

  route('GET', '/api/models', async ({ deps }) => {
    const lists = await Promise.all(deps.engines.map((e) => e.models().catch(() => [] as readonly string[])));
    const ids = [...new Set(lists.flat())];
    const models: ModelDto[] = ids.map((id) => MODEL_PRESETS[id] ?? { id, label: id, steps: 8 });
    return { json: models };
  }),

  route('GET', '/api/storage', async ({ deps }) => {
    const labels = Object.fromEntries(deps.engines.map((e) => [e.id, e.label]));
    return { json: await readStorage(deps.modelDirs, Object.values(PRESET_FILES), labels) };
  }),

  route('POST', '/api/jobs', async ({ deps, req }) => {
    const dto = parseDto(CreateJobDto, await readJson(req));
    return { json: await submitJobs(deps, dto) };
  }),

  route('GET', '/api/tasks', async ({ deps }) => {
    const lists = await Promise.all(deps.engines.map((e) => e.tasks().catch(() => [] as readonly string[])));
    const ids = new Set(lists.flat());
    return { json: TASK_LIST.filter((t) => ids.has(t.id)) };
  }),

  route('POST', '/api/uploads', async ({ deps, req }) => {
    const bytes = await readBytes(req, MAX_UPLOAD);
    const info = imageInfo(bytes);
    if (!info) throw new HttpError(415, 'PNG·JPEG·WebP만 올릴 수 있다');
    const id = `${UPLOAD_PREFIX}${randomUUID()}`;
    await deps.store.saveImage(id, bytes);
    const body: UploadDto = { id, width: info.width, height: info.height };
    return { json: body };
  }),

  route('POST', '/api/edits', async ({ deps, req }) => {
    const dto = parseDto(CreateEditDto, await readJson(req));
    return { json: await submitEdits(deps, dto) };
  }),

  route('GET', '/api/workflows', async ({ deps }) => ({ json: await listWorkflows(deps) })),
  route('POST', '/api/workflows/import', async ({ deps, req }) => {
    const q = new URL(req.url ?? '', 'http://localhost').searchParams;
    const name = q.get('name');
    if (!name) throw new HttpError(400, 'name required');
    const engine = q.get('engine') ?? undefined;
    const bytes = await readBytes(req, MAX_WORKFLOW);
    return { json: await importWorkflow(deps, { name, bytes, ...(engine ? { engine } : {}) }) };
  }),
  route('GET', '/api/workflows/:workflowId', async ({ deps, params }) => ({
    json: await getWorkflowDetail(deps, params.workflowId ?? ''),
  })),
  route('PATCH', '/api/workflows/:workflowId', async ({ deps, params, req }) => ({
    json: await patchWorkflow(deps, params.workflowId ?? '', parseDto(PatchWorkflowDto, await readJson(req))),
  })),
  route('DELETE', '/api/workflows/:workflowId', async ({ deps, params }) => {
    await removeWorkflow(deps, params.workflowId ?? '');
    return { status: 204 };
  }),
  route('POST', '/api/workflows/:workflowId/duplicate', async ({ deps, params }) => ({
    json: await duplicateWorkflow(deps, params.workflowId ?? ''),
  })),
  route('GET', '/api/workflows/:workflowId/arrange', async ({ deps, params }) => ({
    json: await arrangeWorkflow(deps, params.workflowId ?? ''),
  })),
  route('PUT', '/api/workflows/:workflowId/layout', async ({ deps, params, req }) => ({
    json: await saveWorkflowLayout(deps, params.workflowId ?? '', parseDto(SaveLayoutDto, await readJson(req))),
  })),
  route('POST', '/api/workflows/:workflowId/run', async ({ deps, params, req }) => ({
    json: await runWorkflow(deps, params.workflowId ?? '', parseDto(RunDto, await readJson(req))),
  })),

  route('GET', '/api/customs', ({ deps }) => ({ json: deps.store.customs.list() })),
  route('POST', '/api/customs', async ({ deps, req }) => ({
    json: await createCustom(deps, parseDto(CreateCustomDto, await readJson(req))),
  })),
  route('PATCH', '/api/customs/:id', async ({ deps, params, req }) => ({
    json: await patchCustom(deps, params.id ?? '', parseDto(PatchCustomDto, await readJson(req))),
  })),
  route('DELETE', '/api/customs/:id', ({ deps, params }) => {
    removeCustom(deps.store, params.id ?? '');
    return { status: 204 };
  }),
  route('POST', '/api/customs/:id/run', async ({ deps, params, req }) => ({
    json: await runCustom(deps, params.id ?? '', parseDto(RunDto, await readJson(req))),
  })),

  route('GET', '/api/jobs', ({ deps }) => ({ json: deps.store.listJobs().map(toJobDto) })),

  route('POST', '/api/jobs/:id/cancel', async ({ deps, params }) => ({
    json: await cancelJob(deps.store, deps.engines, params.id ?? ''),
  })),

  route('GET', '/api/assets', ({ deps }) => ({ json: deps.store.listAssets(false).map(toAssetDto) })),

  route('PATCH', '/api/assets/:id', async ({ deps, params, req }) => {
    const asset = deps.store.getAsset(params.id ?? '');
    if (!asset) throw new HttpError(404, 'asset not found');
    const dto = parseDto(PatchAssetDto, await readJson(req));
    const updated = { ...asset, ...(dto.favorite !== undefined ? { favorite: dto.favorite } : {}) };
    deps.store.saveAsset(updated);
    return { json: toAssetDto(updated) };
  }),

  route('DELETE', '/api/assets/:id', ({ deps, params }) => {
    const asset = deps.store.getAsset(params.id ?? '');
    if (!asset) throw new HttpError(404, 'asset not found');
    deps.store.saveAsset({ ...asset, hidden: true });
    return { status: 204 };
  }),

  route('POST', '/api/assets/:id/restore', ({ deps, params }) => {
    const asset = deps.store.getAsset(params.id ?? '');
    if (!asset) throw new HttpError(404, 'asset not found');
    const updated = { ...asset, hidden: false };
    deps.store.saveAsset(updated);
    return { json: toAssetDto(updated) };
  }),

  route('GET', '/api/assets/:id/file', async ({ deps, params }) => {
    const bytes = await deps.store.readImage(params.id ?? '');
    if (!bytes) throw new HttpError(404, 'image not found');
    return { file: bytes, type: 'image/png', cache: IMMUTABLE };
  }),

  route('GET', '/api/jobs/:id/preview', ({ deps, params }) => {
    const job = deps.store.getJob(params.id ?? '');
    const bytes = job && deps.engines.find((e) => e.id === job.engine)?.preview(job.promptId);
    if (!job?.preview || !bytes) throw new HttpError(404, 'no preview');
    return { file: bytes, type: 'image/jpeg', cache: 'no-store' };
  }),
];

/** 워크플로 id(`<engine>:<path>`)는 URL 인코딩된 경로를 복원하되 경로 조작을 차단한다. */
function decodeWorkflowId(seg: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(seg);
  } catch {
    return null;
  }
  if (!decoded || decoded.length > 512 || decoded.includes('\0') || decoded.includes('\\')) return null;
  if (decoded.split('/').some((s) => s === '..' || s === '.')) return null;
  return decoded;
}

function matchRoute(method: string, path: string): { route: Route; params: Params } | null {
  const segs = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.segments.length !== segs.length) continue;
    const params: Params = {};
    let matched = true;
    for (let i = 0; i < segs.length; i++) {
      const pattern = r.segments[i];
      const seg = segs[i];
      if (!pattern || !seg) {
        matched = false;
        break;
      }
      if (pattern === ':workflowId') {
        const decoded = decodeWorkflowId(seg);
        if (!decoded) {
          matched = false;
          break;
        }
        params.workflowId = decoded;
      } else if (pattern.startsWith(':')) {
        // id 파라미터는 영숫자·하이픈만 허용(파일 경로로 쓰이므로 경로 조작 차단).
        if (!/^[\w-]{1,64}$/.test(seg)) {
          matched = false;
          break;
        }
        params[pattern.slice(1)] = seg;
      } else if (pattern !== seg) {
        matched = false;
        break;
      }
    }
    if (matched) return { route: r, params };
  }
  return null;
}

/** JOB-002: 작업 목록을 SSE로 보낸다. 연결 즉시 한 번, 이후 바뀔 때마다(한 틱에 여러 번 바뀌면 한 번으로 묶는다). */
function streamJobs(store: Store, res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  const send = () => res.write(`event: jobs\ndata: ${JSON.stringify(store.listJobs().map(toJobDto))}\n\n`);
  let pending = false;
  const off = store.subscribe(() => {
    if (pending) return;
    pending = true;
    setImmediate(() => {
      pending = false;
      send();
    });
  });
  // 프록시가 유휴 연결을 끊지 않도록 주석 줄로 깨운다.
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  res.on('close', () => {
    off();
    clearInterval(ping);
  });
  send();
}

export function createApp(rawDeps: HostDeps): Server {
  const deps: Required<HostDeps> = {
    engines: rawDeps.engines,
    store: rawDeps.store,
    now: rawDeps.now ?? Date.now,
    modelDirs: rawDeps.modelDirs ?? {},
    memory: rawDeps.memory ?? (() => ({ total: totalmem(), free: freemem() })),
    random: rawDeps.random ?? Math.random,
    createEngine:
      rawDeps.createEngine ?? ((cfg) => createComfyHttp({ id: cfg.id, label: cfg.label, baseUrl: cfg.url })),
  };

  const fixedEngines = [...rawDeps.engines];
  const fixedIds = new Set(fixedEngines.map((e) => e.id));
  for (const saved of [...deps.store.engines.list()].reverse()) {
    if (!deps.engines.some((e) => e.id === saved.id)) {
      deps.engines.push(deps.createEngine({ id: saved.id, label: saved.label, url: saved.url }));
    }
  }

  return createServer(async (req, res) => {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (req.method === 'GET' && path === '/api/events') return streamJobs(deps.store, res);
    const match = matchRoute(req.method ?? 'GET', path);
    if (!match) {
      res.writeHead(404).end();
      return;
    }
    try {
      const result = await match.route.handler({ deps, fixedEngines, fixedIds, params: match.params, req });
      if ('json' in result) {
        res.writeHead(result.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(result.json));
      } else if ('file' in result) {
        res.writeHead(200, { 'content-type': result.type, 'cache-control': result.cache }).end(result.file);
      } else {
        res.writeHead(result.status).end();
      }
    } catch (err) {
      if (err instanceof HttpError) {
        res.writeHead(err.status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: err.message }));
        return;
      }
      console.error(err);
      res.writeHead(500).end();
    }
  });
}
