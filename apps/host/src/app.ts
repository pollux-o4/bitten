// 로컬 데몬 HTTP 경계. 라우트 표로 세그먼트를 매칭하고 valibot으로 입력을 검증한다.

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { freemem, totalmem } from 'node:os';
import { createComfyHttp } from '@bitten/comfy';
import {
  AssetFileSize,
  AssetIdsDto,
  AssetLocation,
  CreateCustomDto,
  CreateEditDto,
  CreateEngineDto,
  CreateJobDto,
  CreateWorkflowFolderDto,
  type DiscoveredEngineDto,
  type EngineConfigDto,
  type HealthDto,
  ModelDownloadCancelDto,
  ModelDownloadDto,
  type ModelDto,
  ModelLinkDto,
  OfficialSyncDto,
  PatchAssetDto,
  PatchCustomDto,
  PatchEngineDto,
  PatchWorkflowDto,
  PatchWorkflowFolderDto,
  parseModelFileQuery,
  RemoveWorkflowFolderDto,
  RestoreMode,
  RunDto,
  SaveLayoutDto,
  type UploadDto,
  VaultCheckRecoveryDto,
  VaultResetPinDto,
  VaultSetupDto,
  VaultUnlockDto,
} from '@bitten/contracts';
import { type ComfyPort, toGB } from '@bitten/domain';
import * as v from 'valibot';
import { type AssetService, createAssetService } from './assets.ts';
import { createBackup, exportAssets, previewBackup, restoreBackup } from './backup.ts';
import { createFileBlobStore } from './blob-store.ts';
import { removeEngineOutput } from './comfy-import.ts';
import { discoverEngines } from './discover.ts';
import type { EngineRegistry } from './engine-registry.ts';
import { checkEngineUrl, defaultLookup, type LookupFn } from './engine-url.ts';
import { imageInfo } from './image.ts';
import {
  cancelJob,
  HttpError,
  MODEL_PRESETS,
  submitEdits,
  submitJobs,
  TASK_LIST,
  toJobDto,
  UPLOAD_PREFIX,
} from './jobs.ts';
import { authorizeMcp, createMcpHandler, isSupportedVersion } from './mcp.ts';
import { type Catalog, catalogFor, kindsOf, pageOf, summarize } from './model-catalog.ts';
import { createModelDownloads, type ModelDownloads } from './model-download.ts';
import { setLink } from './model-links.ts';
import { createHttpTemplateSource, createOfficialService, type TemplateSource, thumbType } from './official.ts';
import { createRenditions, type Rendition } from './renditions.ts';
import { createNodeSpaceProbe, getSpace, LOW_SPACE_BYTES, type SpaceProbe } from './space.ts';
import type { EngineRecord, Store } from './store.ts';
import { createVaultService, type VaultService } from './vault.ts';
import {
  createWorkflowFolder,
  listWorkflows,
  removeWorkflow,
  removeWorkflowFolder,
  renameWorkflowFolder,
} from './workflow-files.ts';
import { createCustom, patchCustom, removeCustom, runCustom, runWorkflow } from './workflow-run.ts';
import {
  arrangeWorkflow,
  duplicateWorkflow,
  getWorkflowDetail,
  importWorkflow,
  patchWorkflow,
  saveWorkflowLayout,
} from './workflows.ts';

export interface HostDeps {
  /** 엔진 집합의 정본. 조정 루프와 같은 인스턴스를 넘긴다(main). 동적 엔진은 여기에 put/remove된다. */
  engines: EngineRegistry;
  store: Store;
  /** HOST-003: 엔진 id → ComfyUI models 폴더. */
  modelDirs?: Record<string, string>;
  /** GAL-005: ComfyUI `output/` 폴더들(영구 삭제·비밀 이동 시 원본 제거). */
  outputDirs?: readonly string[];
  /** HOST-001: 시스템 메모리(바이트). 테스트가 바꿔 끼운다. */
  memory?: () => { total: number; free: number };
  now?: () => number;
  random?: () => number;
  /** HOST-001: 동적 엔진 생성기. 테스트가 가짜 ComfyPort로 바꾼다. */
  createEngine?: (cfg: { id: string; label: string; url: string }) => ComfyPort;
  /** HOST-004: 같은 PC 기본 포트에서 ComfyUI 찾기. known = 이미 등록된 주소. 테스트·가짜 모드가 바꿔 끼운다. */
  discover?: (known: readonly string[]) => Promise<DiscoveredEngineDto[]>;
  /** HOST-004: 환경변수로 고정된 엔진 주소(찾기에서 뺀다). */
  fixedUrls?: readonly string[];
  /** MCP-001: 있으면 /mcp에 Bearer 토큰 필수, 없으면 loopback만. */
  mcpToken?: string;
  /** HOST-004: 엔진 주소의 이름 풀이(주소 정책 검사용). 테스트가 바꿔 끼운다. */
  lookup?: LookupFn;
  /** host 자신의 포트(자기 자신을 엔진으로 등록하지 않게). createApp이 채운다. */
  selfPort?: () => number | undefined;
  /** GAL-003: 비밀 폴더 암호화 파일 저장 경로(없으면 메모리). */
  vaultDir?: string;
  /** GAL-003: 테스트용 VaultService 주입. */
  vault?: VaultService;
  /** HOST-003: 디스크 공간 조회 포트. 테스트가 바꿔 끼운다. */
  spaceProbe?: SpaceProbe;
  /** HOST-003: 남은 공간 경고 기준(바이트). */
  lowSpaceBytes?: number;
  /** WF-002: 공식 템플릿 원격 소스. 테스트가 로컬 픽스처로 바꾼다. */
  templateSourceFor?: (engineId: string) => TemplateSource;
  /** WF-002·goal-core/m2: 빠진 모델 받기. 테스트가 가짜 fetch·공간으로 바꿔 끼운다. */
  modelDownloads?: ModelDownloads;
}

type Params = Record<string, string>;
type RouteResult =
  | { status?: number; json: unknown; headers?: Record<string, string> }
  | { file: Uint8Array; type: string; cache: string; etag?: string; disposition?: string }
  | { status: 204 | 304; headers?: Record<string, string> };

interface Route {
  method: string;
  segments: string[];
  handler: (ctx: {
    deps: Required<HostDeps>;
    assets: AssetService;
    /** GAL-001: 파일 크기별 응답 규칙. */
    renditions: Record<AssetFileSize, Rendition>;
    vault: VaultService;
    fixedEngines: readonly ComfyPort[];
    fixedIds: ReadonlySet<string>;
    /** HOST-003: 저장소 스냅숏(짧게 기억, 동시 요청은 한 번 읽기). */
    catalog: () => Promise<Catalog>;
    url: URL;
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
/** 같은 서버 판정 키: 스킴·호스트(소문자)·포트, 끝 슬래시 무시. */
function urlKey(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return normalizeUrl(url);
  }
}

/** HOST-004: 주소 정책을 통과하고 실제로 ComfyUI가 응답해야 등록한다. 실패하면 저장하지 않는다. */
async function admitEngine(
  deps: Required<HostDeps>,
  cfg: { id: string; label: string; url: string },
): Promise<ComfyPort> {
  const reason = await checkEngineUrl(cfg.url, { lookup: deps.lookup, selfPort: deps.selfPort() });
  if (reason) throw new HttpError(400, reason);
  const same = (u: string) => urlKey(u) === urlKey(cfg.url);
  const taken = deps.fixedUrls.some(same) || [...deps.store.engines.list()].some((e) => e.id !== cfg.id && same(e.url));
  if (taken) throw new HttpError(409, '이미 연결된 ComfyUI예요.');
  const port = deps.createEngine(cfg);
  const health = await port.health().catch(() => undefined);
  if (health?.state !== 'up') throw new HttpError(422, 'ComfyUI에 연결할 수 없어요. 주소와 실행 여부를 확인해 주세요.');
  if (health.instance && (await findInstance(deps.engines.list(), health.instance, cfg.id))) {
    throw new HttpError(409, '이미 연결된 ComfyUI예요(다른 주소로 등록돼 있어요).');
  }
  return port;
}

/** 주소가 달라도 같은 프로세스인 엔진을 찾는다. 다른 엔진들은 병렬로 묻는다: O(n) 호출, 지연은 가장 느린 하나. */
async function findInstance(
  engines: readonly ComfyPort[],
  instance: string,
  exceptId: string,
): Promise<ComfyPort | undefined> {
  const others = engines.filter((e) => e.id !== exceptId);
  const seen = await Promise.all(
    others.map((e) =>
      e.health().then(
        (h) => h.instance,
        () => undefined,
      ),
    ),
  );
  return others[seen.indexOf(instance)];
}

function requireManagedEngine(store: Store, fixedIds: ReadonlySet<string>, id: string): EngineRecord {
  if (fixedIds.has(id)) throw new HttpError(400, 'host에서 관리하는 엔진은 여기서 바꿀 수 없어요.');
  const existing = store.engines.get(id);
  if (!existing) throw new HttpError(404, '이미 없는 엔진이에요. 화면을 새로 고쳐 주세요.');
  return existing;
}

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
/** Tailscale 주소 대역 100.64.0.0/10만. */
const CGNAT = `100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.${OCTET}\\.${OCTET}`;
const ALLOWED_HOST = new RegExp(
  `^(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|${CGNAT}|[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.ts\\.net)(?::\\d{1,5})?$`,
  'i',
);
const ORIGIN_PATTERNS = [
  /^http:\/\/localhost(?::\d{1,5})?$/,
  /^http:\/\/127\.0\.0\.1(?::\d{1,5})?$/,
  /^http:\/\/\[::1\](?::\d{1,5})?$/,
  new RegExp(`^http:\\/\\/${CGNAT}(?::\\d{1,5})?$`),
  /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d{1,5})?$/i,
];

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const isProxyHeader = (h: string) =>
  h === 'forwarded' || h === 'via' || h.startsWith('x-forwarded-') || h.startsWith('tailscale-');

/** MCP-001: 프록시(tailscale serve 등)를 거쳤거나 Host가 루프백 이름이 아니면 루프백 신뢰를 주지 않는다(DNS 리바인딩·프록시 우회 차단). */
function isDirectLoopback(req: IncomingMessage): boolean {
  if (Object.keys(req.headers).some(isProxyHeader)) return false;
  return LOOPBACK_HOST.test(req.headers.host ?? '');
}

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

  route('GET', '/api/engines/discover', async ({ deps }) => {
    const known = [...deps.fixedUrls, ...[...deps.store.engines.list()].map((e) => e.url)];
    return { json: await deps.discover(known) };
  }),

  route('POST', '/api/engines', async ({ deps, req }) => {
    const dto = parseDto(CreateEngineDto, await readJson(req));
    const url = normalizeUrl(dto.url);
    const id = `eng-${randomUUID().slice(0, 8)}`;
    const port = await admitEngine(deps, { id, label: dto.label, url });
    const record: EngineRecord = { id, label: dto.label, url, createdAt: deps.now() };
    deps.store.engines.save(record);
    deps.engines.put(port);
    const body: EngineConfigDto = { id, label: dto.label, url, managed: true };
    return { status: 201, json: body };
  }),

  route('PATCH', '/api/engines/:id', async ({ deps, fixedIds, params, req }) => {
    const id = params.id ?? '';
    const existing = requireManagedEngine(deps.store, fixedIds, id);
    const dto = parseDto(PatchEngineDto, await readJson(req));
    const label = dto.label ?? existing.label;
    const url = dto.url !== undefined ? normalizeUrl(dto.url) : existing.url;
    // 주소가 바뀔 때만 다시 확인한다(이름만 바꾸는 건 꺼진 엔진에도 허용).
    const nextPort =
      url === existing.url ? deps.createEngine({ id, label, url }) : await admitEngine(deps, { id, label, url });
    deps.store.engines.save({ ...existing, label, url });
    deps.engines.put(nextPort);
    const body: EngineConfigDto = { id, label, url, managed: true };
    return { json: body };
  }),

  route('DELETE', '/api/engines/:id', ({ deps, fixedIds, params }) => {
    const id = params.id ?? '';
    requireManagedEngine(deps.store, fixedIds, id);
    deps.store.engines.remove(id);
    deps.engines.remove(id);
    return { status: 204 };
  }),
  route('GET', '/api/engines/:id/inputs', async ({ deps, params }) => {
    const id = params.id ?? '';
    const engine = deps.engines.get(id);
    if (!engine) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    return { status: 200, json: { inputs: await engine.listInputs() } };
  }),

  route('GET', '/api/engines/:id/official', async ({ deps, params }) => {
    const official = createOfficialService({
      engines: deps.engines,
      store: deps.store,
      sourceFor: deps.templateSourceFor,
    });
    return { json: await official.list(params.id ?? '') };
  }),

  // 공식 템플릿 썸네일: 엔진 /templates/<file>을 대신 받아 준다(휴대폰은 엔진에 직접 닿지 않는다). 그림 파일만.
  route('GET', '/api/engines/:id/official/thumb/:file', async ({ deps, params }) => {
    const id = params.id ?? '';
    const file = params.file ?? '';
    const type = thumbType(file);
    if (!deps.engines.get(id)) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    if (!type) throw new HttpError(400, `invalid thumbnail: ${file}`, 'request.invalid');
    const bytes = await deps.templateSourceFor(id).fetch(file);
    return { file: bytes, type, cache: 'public, max-age=86400' };
  }),

  route('POST', '/api/engines/:id/models/download', async ({ deps, params, req }) => {
    const dto = parseDto(ModelDownloadDto, await readJson(req));
    return { status: 202, json: await deps.modelDownloads.start(params.id ?? '', dto) };
  }),
  route('POST', '/api/engines/:id/models/download/cancel', async ({ deps, params, req }) => {
    const dto = parseDto(ModelDownloadCancelDto, await readJson(req));
    deps.modelDownloads.cancel(params.id ?? '', dto);
    return { status: 204 };
  }),
  route('PUT', '/api/engines/:id/model-links', async ({ deps, params, req }) => {
    const id = params.id ?? '';
    if (!deps.engines.get(id)) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    const dto = parseDto(ModelLinkDto, await readJson(req));
    setLink(deps.store, id, dto.name, dto.file);
    return { status: 204 };
  }),
  route('GET', '/api/model-downloads', async ({ deps }) => ({ json: deps.modelDownloads.list() })),

  route('POST', '/api/engines/:id/official/sync', async ({ deps, params, req }) => {
    const dto = parseDto(OfficialSyncDto, await readJson(req));
    const official = createOfficialService({
      engines: deps.engines,
      store: deps.store,
      sourceFor: deps.templateSourceFor,
    });
    return { json: await official.sync(params.id ?? '', dto.paths) };
  }),

  route('GET', '/api/health', async ({ deps }) => {
    const engines = await Promise.all(
      deps.engines.list().map(async (e) => {
        try {
          const { instance: _instance, ...h } = await e.health(); // 지문은 host 내부 판정용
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
    const lists = await Promise.all(deps.engines.list().map((e) => e.models().catch(() => [] as readonly string[])));
    const ids = [...new Set(lists.flat())];
    const models: ModelDto[] = ids.map((id) => MODEL_PRESETS[id] ?? { id, label: id, steps: 8 });
    return { json: models };
  }),

  // HOST-003: 같은 스냅숏에서 요약 → 종류별 합 → 파일 쪽으로 내려간다(top-down).
  route('GET', '/api/storage', async ({ catalog }) => ({ json: summarize(await catalog()) })),
  route('GET', '/api/space', async ({ deps, catalog }) => ({
    json: await getSpace({
      probe: deps.spaceProbe,
      store: deps.store,
      catalog,
      lowThresholdBytes: deps.lowSpaceBytes,
    }),
  })),
  route('GET', '/api/model-kinds', async ({ catalog }) => ({ json: kindsOf(await catalog()) })),
  route('GET', '/api/model-files', async ({ catalog, url }) => ({
    json: pageOf(await catalog(), parseModelFileQuery(url.searchParams)),
  })),

  route('POST', '/api/jobs', async ({ deps, req }) => {
    const dto = parseDto(CreateJobDto, await readJson(req));
    return { json: await submitJobs(deps, dto) };
  }),

  route('GET', '/api/tasks', async ({ deps }) => {
    const lists = await Promise.all(deps.engines.list().map((e) => e.tasks().catch(() => [] as readonly string[])));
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
  route('POST', '/api/workflow-folders', async ({ deps, req }) => {
    await createWorkflowFolder(deps, parseDto(CreateWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('PATCH', '/api/workflow-folders', async ({ deps, req }) => {
    await renameWorkflowFolder(deps, parseDto(PatchWorkflowFolderDto, await readJson(req)));
    return { status: 204 };
  }),
  route('DELETE', '/api/workflow-folders', async ({ deps, url }) => {
    await removeWorkflowFolder(deps, parseDto(RemoveWorkflowFolderDto, { path: url.searchParams.get('path') }).path);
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

  route('GET', '/api/assets', ({ assets, url, req }) => {
    const raw = url.searchParams.get('location');
    const location = raw === null ? 'library' : parseDto(AssetLocation, raw);
    return { json: assets.list(location, req) };
  }),

  route('PATCH', '/api/assets/:id', async ({ assets, params, req }) => {
    const dto = parseDto(PatchAssetDto, await readJson(req));
    return { json: assets.patch(params.id ?? '', dto, req) };
  }),

  route('DELETE', '/api/assets/:id', ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    assets.trash([id]);
    return { status: 204 };
  }),

  route('POST', '/api/assets/:id/restore', ({ assets, params, req }) => {
    const id = params.id ?? '';
    assets.require(id, req);
    const [restored] = assets.restore([id]);
    return { json: restored };
  }),

  route('POST', '/api/assets/trash', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    assets.trash(dto.ids);
    return { status: 204 };
  }),

  route('POST', '/api/assets/restore', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: assets.restore(dto.ids) };
  }),

  route('POST', '/api/assets/purge', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.purge(dto.ids);
    return { status: 204 };
  }),

  route('POST', '/api/assets/empty-trash', async ({ assets }) => {
    await assets.emptyTrash();
    return { status: 204 };
  }),

  route('POST', '/api/assets/children', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    return { json: { count: assets.childrenCount(dto.ids) } };
  }),

  route('POST', '/api/assets/vault', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.vault(dto.ids, req);
    return { status: 204 };
  }),

  route('POST', '/api/assets/unvault', async ({ assets, req }) => {
    const dto = parseDto(AssetIdsDto, await readJson(req));
    await assets.unvault(dto.ids, req);
    return { status: 204 };
  }),

  route('GET', '/api/vault', ({ vault, req }) => ({ json: vault.status(req) })),

  route('POST', '/api/vault/setup', async ({ vault, req }) => {
    const dto = parseDto(VaultSetupDto, await readJson(req));
    vault.setup(dto.pin, dto.recovery);
    return { status: 204 };
  }),

  route('POST', '/api/vault/unlock', async ({ vault, req }) => {
    const dto = parseDto(VaultUnlockDto, await readJson(req));
    const { cookie } = vault.unlock(dto.pin);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', '/api/vault/lock', ({ vault, req }) => {
    const { cookie } = vault.lock(req);
    return { status: 204, headers: { 'set-cookie': cookie } };
  }),

  route('POST', '/api/vault/reset-pin', async ({ vault, req }) => {
    const dto = parseDto(VaultResetPinDto, await readJson(req));
    vault.resetPin(dto.recovery, dto.pin);
    return { status: 204 };
  }),

  route('POST', '/api/vault/check-recovery', async ({ vault, req }) => {
    const dto = parseDto(VaultCheckRecoveryDto, await readJson(req));
    return { json: { ok: vault.checkRecovery(dto.recovery) } };
  }),

  route('GET', '/api/assets/:id/file', async ({ assets, renditions, params, url, req }) => {
    const rendition = renditions[parseDto(AssetFileSize, url.searchParams.get('size') ?? 'original')];
    // 권한(비밀 폴더 잠금)은 크기와 무관하게 같은 정문(assets.file)에서만 판정한다.
    const { etag: base, read } = await assets.open(params.id ?? '', req);
    const etag = rendition.etag(base);
    // 바뀌지 않았으면 본문 없이(디스크도 읽지 않고) 304. no-cache라 매번 묻지만 같은 사진은 다시 받지 않는다.
    if (req.headers['if-none-match'] === etag) return { status: 304 };
    const { bytes: file, type } = await rendition.render(read, etag);
    return { file, type, cache: 'private, no-cache', etag };
  }),

  route('POST', '/api/backup', async ({ deps, assets, vault, url, req }) => {
    const includeVault = url.searchParams.get('vault') === '1';
    const { bytes, filename } = await createBackup(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe, now: deps.now },
      { includeVault, req },
    );
    return {
      file: bytes,
      type: 'application/octet-stream',
      cache: 'no-store',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    };
  }),

  route('POST', '/api/backup/preview', async ({ req }) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return { json: previewBackup(new Uint8Array(Buffer.concat(chunks))) };
  }),

  route('POST', '/api/backup/restore', async ({ deps, assets, vault, url, req }) => {
    const mode = v.parse(RestoreMode, url.searchParams.get('mode') ?? 'merge');
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const result = await restoreBackup(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe, now: deps.now },
      new Uint8Array(Buffer.concat(chunks)),
      mode,
    );
    return { json: result };
  }),

  route('POST', '/api/assets/export', async ({ deps, assets, vault, req }) => {
    const body = v.parse(AssetIdsDto, await readJson(req));
    const zipBytes = await exportAssets(
      { store: deps.store, assets, vault, spaceProbe: deps.spaceProbe },
      body.ids,
      req,
    );
    return {
      file: zipBytes,
      type: 'application/zip',
      cache: 'no-store',
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent('bitten-export.zip')}`,
    };
  }),

  route('GET', '/api/jobs/:id/preview', ({ deps, params }) => {
    const job = deps.store.getJob(params.id ?? '');
    const bytes = job && deps.engines.get(job.engine)?.preview(job.promptId);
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
      } else if (pattern === ':file') {
        // 그림 파일 이름: 영숫자·하이픈 + 확장자 하나(경로 구분자·'..' 없음).
        if (!/^[\w-]{1,160}\.[a-z]{2,5}$/i.test(seg)) {
          matched = false;
          break;
        }
        params.file = seg;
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

/** JOB-002: 작업 목록 및 자산 변경을 SSE로 보낸다. 연결 즉시 jobs를 한 번, 이후 바뀔 때마다(한 틱에 여러 번 바뀌면 한 번으로 묶는다). */
function streamJobs(store: Store, assets: AssetService, res: ServerResponse): void {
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
  let assetsPending = false;
  const offAssets = assets.subscribe(() => {
    if (assetsPending) return;
    assetsPending = true;
    setImmediate(() => {
      assetsPending = false;
      res.write('event: assets\ndata: \n\n');
    });
  });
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
    modelDownloads:
      rawDeps.modelDownloads ??
      createModelDownloads({
        probe: spaceProbe,
        folderOf: async (id, dir) => (await rawDeps.engines.get(id)?.folderPaths())?.[dir]?.[0],
      }),
  };

  const fixedEngines = [...rawDeps.engines.list()];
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
    if (reqPath === '/mcp') return serveMcp(req, res);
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
    if (req.method === 'GET' && path === '/api/events') return streamJobs(deps.store, assets, res);
    const match = matchRoute(req.method ?? 'GET', path);
    if (!match) {
      res.writeHead(404).end();
      return;
    }
    try {
      const result = await match.route.handler({
        deps,
        assets,
        renditions,
        vault,
        fixedEngines,
        fixedIds,
        catalog,
        url,
        params: match.params,
        req,
      });
      if ('json' in result) {
        res
          .writeHead(result.status ?? 200, { 'content-type': 'application/json', ...result.headers })
          .end(JSON.stringify(result.json));
      } else if ('file' in result) {
        res
          .writeHead(200, {
            'content-type': result.type,
            'cache-control': result.cache,
            ...(result.etag ? { etag: result.etag } : {}),
            ...(result.disposition ? { 'content-disposition': result.disposition } : {}),
          })
          .end(result.file);
      } else {
        res.writeHead(result.status, result.headers).end();
      }
    } catch (err) {
      if (err instanceof HttpError) {
        res
          .writeHead(err.status, { 'content-type': 'application/json' })
          .end(JSON.stringify({ error: err.message, ...(err.code ? { code: err.code } : {}) }));
        return;
      }
      console.error(err);
      res.writeHead(500).end();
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
