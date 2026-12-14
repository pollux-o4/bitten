// host API 클라이언트. 응답은 contracts 스키마로 검증한다(경계에서 한 번).
import {
  API,
  AssetDto,
  type AssetFileSize,
  type AssetIdsDto,
  type AssetLocation,
  type AssistChatDto,
  AssistEvent,
  AssistLinkDto,
  type AssistProbeDto,
  AssistProbeResultDto,
  AssistSettingsDto,
  apiPath,
  BackupPreviewDto,
  BackupResultDto,
  type CreateAssistLinkDto,
  type CreateCustomDto,
  type CreateEngineDto,
  type CreateWorkflowFolderDto,
  CustomDto,
  createSseDecoder,
  DiscoveredEngineDto,
  EngineConfigDto,
  ERROR_CODES,
  type ErrorBody,
  type ErrorCode,
  HealthDto,
  JobDto,
  type McpStatusDto,
  type ModelDownloadCancelDto,
  type ModelDownloadDto,
  ModelDownloadState,
  ModelFilePageDto,
  type ModelFileQuery,
  ModelKindDto,
  type ModelLinkDto,
  OfficialWorkflowDto,
  type PatchAssetDto,
  type PatchAssistDto,
  type PatchAssistLinkDto,
  type PatchCustomDto,
  type PatchEngineDto,
  type PatchPlanDto,
  type PatchWorkflowDto,
  type PatchWorkflowFolderDto,
  PlacementDto,
  PlanDto,
  RemoteDto,
  type RunDto,
  type SaveLayoutDto,
  SpaceDto,
  StorageDto,
  UploadDto,
  type VaultCheckRecoveryDto,
  type VaultResetPinDto,
  type VaultSetupDto,
  VaultStatusDto,
  type VaultUnlockDto,
  WorkflowDetailDto,
  WorkflowDto,
} from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';
import { tError } from './errors';

const url = (path: string) => path; // host = 화면을 보낸 곳(origin)

const HEALTH_TIMEOUT_MS = 4000;

/** host 실패 응답. message는 화면 문구, status·code는 화면 갈래를 고르는 데 쓴다(code 정본은 contracts). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ErrorCode,
    /** host가 함께 보낸 값(예: 잠금 해제 시각 retryAt). 화면이 남은 시간 같은 것을 직접 그릴 때 쓴다. */
    readonly params?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
  }
}

/** 오류 본문 → ApiError. 코드가 있으면 문구 사전, 없으면 host 메시지, 그것도 없으면 기본값. */
async function failure(res: Response, fallback: string): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as Partial<ErrorBody> & { error?: string; code?: string };
  if (body.code && (ERROR_CODES as readonly string[]).includes(body.code)) {
    const code = body.code as ErrorCode;
    return new ApiError(
      tError({ code, ...(body.params ? { params: body.params } : {}) }),
      res.status,
      code,
      body.params,
    );
  }
  return new ApiError(body.error ?? fallback, res.status);
}

/** 실패를 지켜보는 쪽(옵저버): 진입점이 갈래 전환 같은 앱 전체 반응을 붙인다. api는 화면을 모른다. */
const failureWatchers = new Set<(err: ApiError) => void>();
export const watchFailures = (fn: (err: ApiError) => void): void => void failureWatchers.add(fn);

/** 모든 요청의 한 길: 주소 붙이기 → 보내기 → 실패를 ApiError로(본문은 여기서 한 번 다 읽는다). */
async function send(path: string, init: RequestInit = {}, fallback?: (status: number) => string): Promise<Response> {
  const res = await fetch(url(path), init);
  if (!res.ok) {
    const err = await failure(res, fallback?.(res.status) ?? t('error.request.failed', { status: res.status }));
    for (const fn of failureWatchers) fn(err);
    throw err;
  }
  return res;
}

/** 스키마가 없는 응답(인터페이스 DTO)용 JSON 요청. 쿠키 세션(함께 쓰기)도 같은 길로 보낸다. */
export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await send(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** 바이너리 응답(봉인본·그림). 실패 갈래는 request와 같다. */
export async function requestBytes(path: string): Promise<Uint8Array> {
  const res = await send(path, { credentials: 'same-origin' });
  return new Uint8Array(await res.arrayBuffer());
}

async function call<S extends v.GenericSchema>(
  schema: S,
  path: string,
  init?: RequestInit,
  timeoutMs?: number,
): Promise<v.InferOutput<S>> {
  const signal =
    timeoutMs && typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
      ? AbortSignal.timeout(timeoutMs)
      : init?.signal;
  const res = await send(path, {
    ...init,
    ...(signal ? { signal } : {}),
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  // 204는 본문이 없다: 빈 본문을 JSON으로 읽지 않는다.
  return v.parse(schema, res.status === 204 ? undefined : await res.json());
}

const remove = async (path: string): Promise<void> => {
  await send(path, { method: 'DELETE' }, (status) => t('error.delete.failed', { status }));
};
const blob = async (path: string, init: RequestInit): Promise<Blob> => (await send(path, init)).blob();

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/** SSE 응답 → 계약 이벤트(Iterator). 실패 응답은 send가 화면 문구로 던진다. */
async function* events<S extends v.GenericSchema>(schema: S, path: string, init: RequestInit) {
  const res = await send(path, { ...init, headers: { 'content-type': 'application/json' } });
  if (!res.body) return;
  const decoder = createSseDecoder();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = (payloads: string[]) =>
    payloads.flatMap((p) => {
      const r = v.safeParse(schema, JSON.parse(p));
      return r.success ? [r.output as v.InferOutput<S>] : [];
    });
  for (let r = await reader.read(); !r.done; r = await reader.read()) yield* parse(decoder.push(r.value));
  yield* parse(decoder.end());
}

export const api = {
  health: () => call(HealthDto, API.health, undefined, HEALTH_TIMEOUT_MS),
  engines: () => call(v.array(EngineConfigDto), API.engines),
  discover: () => call(v.array(DiscoveredEngineDto), API.discover),
  createEngine: (req: CreateEngineDto) => call(EngineConfigDto, API.engines, json('POST', req)),
  patchEngine: (id: string, req: PatchEngineDto) =>
    call(EngineConfigDto, apiPath(API.engine, { id }), json('PATCH', req)),
  removeEngine: (id: string) => remove(apiPath(API.engine, { id })),
  jobs: () => call(v.array(JobDto), API.jobs),
  storage: () => call(StorageDto, API.storage),
  space: () => call(SpaceDto, API.space),
  remote: () => call(RemoteDto, API.remote),
  /** MCP-001 4 */
  mcpStatus: () => request<McpStatusDto>(API.mcpStatus),
  /** LIC-001·REP-001 */
  plan: () => call(PlanDto, API.plan),
  patchPlan: (req: PatchPlanDto) => call(PlanDto, API.plan, json('PUT', req)),
  /** ASSIST-001 */
  assist: () => call(AssistSettingsDto, API.assist),
  patchAssist: (req: PatchAssistDto) => call(AssistSettingsDto, API.assist, json('PUT', req), 6000),
  /** ASSIST-003 */
  createAssistLink: (req: CreateAssistLinkDto) => call(AssistLinkDto, API.assistLinks, json('POST', req), 6000),
  patchAssistLink: (id: string, req: PatchAssistLinkDto) =>
    call(AssistLinkDto, apiPath(API.assistLink, { id }), json('PATCH', req), 6000),
  removeAssistLink: (id: string) => remove(apiPath(API.assistLink, { id })),
  probeAssist: (req: AssistProbeDto) => call(AssistProbeResultDto, API.assistProbe, json('POST', req), 6000),
  assistChat: (req: AssistChatDto, signal: AbortSignal) =>
    events(AssistEvent, API.assistChat, { ...json('POST', req), signal }),
  modelKinds: () => call(v.array(ModelKindDto), API.modelKinds),
  /** HOST-003: 종류·검색어로 거른 모델 파일 한 쪽. 빈 값은 보내지 않는다. */
  modelFiles: (query: Partial<ModelFileQuery>) => {
    const qs = new URLSearchParams();
    for (const [k, val] of Object.entries(query)) if (val !== undefined && val !== '') qs.set(k, String(val));
    return call(ModelFilePageDto, `${API.modelFiles}?${qs}`);
  },
  /** EDIT-002: 파일 바이트를 그대로 보낸다. */
  upload: (file: Blob) =>
    call(UploadDto, API.uploads, { method: 'POST', body: file, headers: { 'content-type': file.type } }),
  workflows: () => call(v.array(WorkflowDto), API.workflows),
  workflow: (id: string) => call(WorkflowDetailDto, apiPath(API.workflow, { workflowId: id })),
  /** WF-002: 파일(.json·.png·.webp) 바이트를 그대로 보낸다. 엔진 workflows/ 폴더에 저장된다. */
  importWorkflow: (file: File) =>
    call(WorkflowDetailDto, `${API.workflowImport}?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      body: file,
      headers: { 'content-type': 'application/octet-stream' },
    }),
  patchWorkflow: (id: string, req: PatchWorkflowDto) =>
    call(WorkflowDetailDto, apiPath(API.workflow, { workflowId: id }), json('PATCH', req)),
  /** WF-002: 고른 값대로 입력 칸 구성을 다시 받는다. */
  workflowOptions: (id: string, values: Record<string, unknown>) =>
    call(WorkflowDetailDto, apiPath(API.workflowOptions, { workflowId: id }), json('POST', { values })),
  /** WF-003: 자동 정리 제안(저장 안 함) · 배치 저장(409 = 연 뒤 ComfyUI에서 바뀜). */
  arrangeWorkflow: (id: string) => call(PlacementDto, apiPath(API.workflowArrange, { workflowId: id })),
  saveLayout: (id: string, req: SaveLayoutDto) =>
    call(WorkflowDetailDto, apiPath(API.workflowLayout, { workflowId: id }), json('PUT', req)),
  duplicateWorkflow: (id: string) =>
    call(WorkflowDetailDto, apiPath(API.workflowDuplicate, { workflowId: id }), { method: 'POST' }),
  removeWorkflow: (id: string) => remove(apiPath(API.workflow, { workflowId: id })),
  /** WF-002 폴더 동작: 하위 폴더까지 한 번에. */
  createWorkflowFolder: (req: CreateWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('POST', req)),
  renameWorkflowFolder: (req: PatchWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('PATCH', req)),
  removeWorkflowFolder: (path: string) => remove(`${API.workflowFolders}?path=${encodeURIComponent(path)}`),
  runWorkflow: (id: string, req: RunDto) =>
    call(v.array(JobDto), apiPath(API.workflowRun, { workflowId: id }), json('POST', req)),
  customs: () => call(v.array(CustomDto), API.customs),
  createCustom: (req: CreateCustomDto) => call(CustomDto, API.customs, json('POST', req)),
  patchCustom: (id: string, req: PatchCustomDto) => call(CustomDto, apiPath(API.custom, { id }), json('PATCH', req)),
  runCustom: (id: string, req: RunDto) => call(v.array(JobDto), apiPath(API.customRun, { id }), json('POST', req)),
  removeCustom: (id: string) => remove(apiPath(API.custom, { id })),
  cancel: (id: string) => call(JobDto, apiPath(API.jobCancel, { id }), { method: 'POST' }),
  assets: (location: AssetLocation = 'library') => call(v.array(AssetDto), `${API.assets}?location=${location}`),
  patch: (id: string, body: PatchAssetDto) => call(AssetDto, apiPath(API.asset, { id }), json('PATCH', body)),
  /** GAL-001: 휴지통으로(되돌리기 가능) · 복구 · 영구 삭제(휴지통 항목만) · 휴지통 비우기. */
  trash: (ids: string[]) => call(v.unknown(), API.assetsTrash, json('POST', { ids } satisfies AssetIdsDto)),
  restore: (ids: string[]) => call(v.array(AssetDto), API.assetsRestore, json('POST', { ids } satisfies AssetIdsDto)),
  purge: (ids: string[]) => call(v.unknown(), API.assetsPurge, json('POST', { ids } satisfies AssetIdsDto)),
  emptyTrash: () => call(v.unknown(), API.assetsEmptyTrash, { method: 'POST' }),
  childrenCount: (ids: string[]) =>
    call(v.object({ count: v.number() }), API.assetsChildren, json('POST', { ids } satisfies AssetIdsDto)),
  vault: (ids: string[]) => call(v.unknown(), API.assetsVault, json('POST', { ids } satisfies AssetIdsDto)),
  unvault: (ids: string[]) => call(v.unknown(), API.assetsUnvault, json('POST', { ids } satisfies AssetIdsDto)),
  vaultStatus: () => call(VaultStatusDto, API.vault),
  vaultSetup: (dto: VaultSetupDto) => call(v.unknown(), API.vaultSetup, json('POST', dto)),
  vaultUnlock: (dto: VaultUnlockDto) => call(v.unknown(), API.vaultUnlock, json('POST', dto)),
  vaultLock: () => call(v.unknown(), API.vaultLock, { method: 'POST' }),
  vaultResetPin: (dto: VaultResetPinDto) => call(v.unknown(), API.vaultResetPin, json('POST', dto)),
  vaultCheckRecovery: (dto: VaultCheckRecoveryDto) =>
    call(v.object({ ok: v.boolean() }), API.vaultCheckRecovery, json('POST', dto)),
  officialList: (engineId: string) => call(v.array(OfficialWorkflowDto), apiPath(API.official, { id: engineId })),
  officialSync: (engineId: string, paths: string[]) =>
    call(v.array(OfficialWorkflowDto), apiPath(API.officialSync, { id: engineId }), json('POST', { paths })),
  modelDownload: (engineId: string, dto: ModelDownloadDto) =>
    call(v.unknown(), apiPath(API.modelDownload, { id: engineId }), json('POST', dto)),
  modelDownloadCancel: (engineId: string, dto: ModelDownloadCancelDto) =>
    call(v.unknown(), apiPath(API.modelDownloadCancel, { id: engineId }), json('POST', dto)),
  modelDownloads: () => call(v.array(ModelDownloadState), API.modelDownloads),
  /** WF-002: 원본 모델 이름을 내 파일에 잇는다(file=null이면 해제). 엔진의 모든 템플릿·실행에 적용. */
  modelLink: (engineId: string, dto: ModelLinkDto) =>
    call(v.unknown(), apiPath(API.modelLinks, { id: engineId }), json('PUT', dto)),
  eventsUrl: () => url(API.events),
  /** 공식 템플릿 썸네일(host가 엔진에서 대신 받아 준다). */
  officialThumbUrl: (engineId: string, file: string) => url(apiPath(API.officialThumb, { id: engineId, file })),
  /** 자산 파일. thumb = 격자·작은 미리보기, original = 뷰어·다운로드(크기 이름의 정본은 contracts AssetFileSize). */
  fileUrl: (id: string, size: AssetFileSize = 'original') =>
    url(`${apiPath(API.assetFile, { id })}${size === 'original' ? '' : `?size=${size}`}`),
  /** 미리보기는 캐시하지 않으므로 단계마다 주소를 바꿔 새 프레임을 받는다. */
  previewUrl: (id: string, step = 0) => url(`${apiPath(API.jobPreview, { id })}?s=${step}`),
  engineInputs: (engineId: string) =>
    call(v.object({ inputs: v.array(v.string()) }), apiPath(API.engineInputs, { id: engineId })),
  createBackup: (includeVault: boolean) => blob(`${API.backup}?vault=${includeVault ? '1' : '0'}`, { method: 'POST' }),
  previewBackup: async (file: Blob) => {
    const buf = await file.arrayBuffer();
    return call(BackupPreviewDto, API.backupPreview, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: buf,
    });
  },
  restoreBackup: async (file: Blob, mode: 'merge' | 'replace') => {
    const buf = await file.arrayBuffer();
    return call(BackupResultDto, `${API.backupRestore}?mode=${mode}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: buf,
    });
  },
  exportAssets: (ids: string[]) => blob(API.assetsExport, json('POST', { ids } satisfies AssetIdsDto)),
};
