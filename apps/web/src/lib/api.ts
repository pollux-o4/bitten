// host API 클라이언트. 응답은 contracts 스키마로 검증한다(경계에서 한 번).
import {
  API,
  AssetDto,
  type AssetFileSize,
  type AssetIdsDto,
  type AssetLocation,
  BackupPreviewDto,
  BackupResultDto,
  type CreateCustomDto,
  type CreateEngineDto,
  type CreateJobDto,
  type CreateWorkflowFolderDto,
  CustomDto,
  DiscoveredEngineDto,
  EngineConfigDto,
  ERROR_CODES,
  type ErrorBody,
  type ErrorCode,
  HealthDto,
  JobDto,
  type ModelDownloadCancelDto,
  type ModelDownloadDto,
  ModelDownloadState,
  ModelDto,
  ModelFilePageDto,
  type ModelFileQuery,
  ModelKindDto,
  type ModelLinkDto,
  OfficialWorkflowDto,
  type PatchAssetDto,
  type PatchCustomDto,
  type PatchEngineDto,
  type PatchWorkflowDto,
  type PatchWorkflowFolderDto,
  PlacementDto,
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
import { activeBaseUrl } from './hosts';

const url = (path: string) => `${activeBaseUrl()}${path}`;

const HEALTH_TIMEOUT_MS = 4000;

/** 오류 본문 → 화면 문구. 코드가 있으면 문구 사전, 없으면 host 메시지, 그것도 없으면 기본값. */
async function failure(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as Partial<ErrorBody> & { error?: string; code?: string };
  if (body.code && (ERROR_CODES as readonly string[]).includes(body.code))
    return tError({ code: body.code as ErrorCode, ...(body.params ? { params: body.params } : {}) });
  return body.error ?? fallback;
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
  const res = await fetch(url(path), {
    ...init,
    ...(signal ? { signal } : {}),
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    throw new Error(await failure(res, `요청 실패 (${res.status})`));
  }
  // 204는 본문이 없다: 빈 본문을 JSON으로 읽지 않는다.
  return v.parse(schema, res.status === 204 ? undefined : await res.json());
}

async function remove(path: string): Promise<void> {
  const res = await fetch(url(path), { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(await failure(res, t('error.delete.failed', { status: res.status })));
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
/** 워크플로 id(`엔진:경로`)는 `/`를 담으므로 한 경로 조각으로 인코딩한다. */
const wf = (id: string) => `${API.workflows}/${encodeURIComponent(id)}`;

export const api = {
  health: () => call(HealthDto, API.health, undefined, HEALTH_TIMEOUT_MS),
  models: () => call(v.array(ModelDto), API.models),
  engines: () => call(v.array(EngineConfigDto), API.engines),
  discover: () => call(v.array(DiscoveredEngineDto), API.discover),
  createEngine: (req: CreateEngineDto) => call(EngineConfigDto, API.engines, json('POST', req)),
  patchEngine: (id: string, req: PatchEngineDto) =>
    call(EngineConfigDto, `${API.engines}/${encodeURIComponent(id)}`, json('PATCH', req)),
  removeEngine: (id: string) => remove(`${API.engines}/${encodeURIComponent(id)}`),
  jobs: () => call(v.array(JobDto), API.jobs),
  create: (req: CreateJobDto) => call(v.array(JobDto), API.jobs, json('POST', req)),
  storage: () => call(StorageDto, API.storage),
  space: () => call(SpaceDto, '/api/space'),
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
  workflow: (id: string) => call(WorkflowDetailDto, wf(id)),
  /** WF-002: 파일(.json·.png·.webp) 바이트를 그대로 보낸다. 엔진 workflows/ 폴더에 저장된다. */
  importWorkflow: (file: File) =>
    call(WorkflowDetailDto, `${API.workflows}/import?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      body: file,
      headers: { 'content-type': 'application/octet-stream' },
    }),
  patchWorkflow: (id: string, req: PatchWorkflowDto) => call(WorkflowDetailDto, wf(id), json('PATCH', req)),
  /** WF-003: 자동 정리 제안(저장 안 함) · 배치 저장(409 = 연 뒤 ComfyUI에서 바뀜). */
  arrangeWorkflow: (id: string) => call(PlacementDto, `${wf(id)}/arrange`),
  saveLayout: (id: string, req: SaveLayoutDto) => call(WorkflowDetailDto, `${wf(id)}/layout`, json('PUT', req)),
  duplicateWorkflow: (id: string) => call(WorkflowDetailDto, `${wf(id)}/duplicate`, { method: 'POST' }),
  removeWorkflow: (id: string) => remove(wf(id)),
  /** WF-002 폴더 동작: 하위 폴더까지 한 번에. */
  createWorkflowFolder: (req: CreateWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('POST', req)),
  renameWorkflowFolder: (req: PatchWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('PATCH', req)),
  removeWorkflowFolder: (path: string) => remove(`${API.workflowFolders}?path=${encodeURIComponent(path)}`),
  runWorkflow: (id: string, req: RunDto) => call(v.array(JobDto), `${wf(id)}/run`, json('POST', req)),
  customs: () => call(v.array(CustomDto), API.customs),
  createCustom: (req: CreateCustomDto) => call(CustomDto, API.customs, json('POST', req)),
  patchCustom: (id: string, req: PatchCustomDto) => call(CustomDto, `${API.customs}/${id}`, json('PATCH', req)),
  runCustom: (id: string, req: RunDto) => call(v.array(JobDto), `${API.customs}/${id}/run`, json('POST', req)),
  remove,
  cancel: (id: string) => call(JobDto, `${API.jobs}/${id}/cancel`, { method: 'POST' }),
  assets: (location: AssetLocation = 'library') => call(v.array(AssetDto), `${API.assets}?location=${location}`),
  patch: (id: string, body: PatchAssetDto) => call(AssetDto, `${API.assets}/${id}`, json('PATCH', body)),
  /** goal-gallery/m2: 휴지통으로(되돌리기 가능) · 복구 · 영구 삭제(휴지통 항목만) · 휴지통 비우기. */
  trash: (ids: string[]) => call(v.unknown(), `${API.assets}/trash`, json('POST', { ids } satisfies AssetIdsDto)),
  restore: (ids: string[]) =>
    call(v.array(AssetDto), `${API.assets}/restore`, json('POST', { ids } satisfies AssetIdsDto)),
  purge: (ids: string[]) => call(v.unknown(), `${API.assets}/purge`, json('POST', { ids } satisfies AssetIdsDto)),
  emptyTrash: () => call(v.unknown(), `${API.assets}/empty-trash`, { method: 'POST' }),
  childrenCount: (ids: string[]) =>
    call(v.object({ count: v.number() }), `${API.assets}/children`, json('POST', { ids } satisfies AssetIdsDto)),
  vault: (ids: string[]) => call(v.unknown(), `${API.assets}/vault`, json('POST', { ids } satisfies AssetIdsDto)),
  unvault: (ids: string[]) => call(v.unknown(), `${API.assets}/unvault`, json('POST', { ids } satisfies AssetIdsDto)),
  vaultStatus: () => call(VaultStatusDto, '/api/vault'),
  vaultSetup: (dto: VaultSetupDto) => call(v.unknown(), '/api/vault/setup', json('POST', dto)),
  vaultUnlock: (dto: VaultUnlockDto) => call(v.unknown(), '/api/vault/unlock', json('POST', dto)),
  vaultLock: () => call(v.unknown(), '/api/vault/lock', { method: 'POST' }),
  vaultResetPin: (dto: VaultResetPinDto) => call(v.unknown(), '/api/vault/reset-pin', json('POST', dto)),
  vaultCheckRecovery: (dto: VaultCheckRecoveryDto) =>
    call(v.object({ ok: v.boolean() }), '/api/vault/check-recovery', json('POST', dto)),
  officialList: (engineId: string) =>
    call(v.array(OfficialWorkflowDto), `/api/engines/${encodeURIComponent(engineId)}/official`),
  officialSync: (engineId: string, paths: string[]) =>
    call(
      v.array(OfficialWorkflowDto),
      `/api/engines/${encodeURIComponent(engineId)}/official/sync`,
      json('POST', { paths }),
    ),
  modelDownload: (engineId: string, dto: ModelDownloadDto) =>
    call(v.unknown(), `/api/engines/${encodeURIComponent(engineId)}/models/download`, json('POST', dto)),
  modelDownloadCancel: (engineId: string, dto: ModelDownloadCancelDto) =>
    call(v.unknown(), `/api/engines/${encodeURIComponent(engineId)}/models/download/cancel`, json('POST', dto)),
  modelDownloads: () => call(v.array(ModelDownloadState), '/api/model-downloads'),
  /** WF-002: 원본 모델 이름을 내 파일에 잇는다(file=null이면 해제). 엔진의 모든 템플릿·실행에 적용. */
  modelLink: (engineId: string, dto: ModelLinkDto) =>
    call(v.unknown(), `/api/engines/${encodeURIComponent(engineId)}/model-links`, json('PUT', dto)),
  eventsUrl: () => url(API.events),
  /** 공식 템플릿 썸네일(host가 엔진에서 대신 받아 준다). */
  officialThumbUrl: (engineId: string, file: string) =>
    url(`/api/engines/${encodeURIComponent(engineId)}/official/thumb/${encodeURIComponent(file)}`),
  /** 자산 파일. thumb = 격자·작은 미리보기, original = 뷰어·다운로드(크기 이름의 정본은 contracts AssetFileSize). */
  fileUrl: (id: string, size: AssetFileSize = 'original') =>
    url(`${API.assets}/${id}/file${size === 'original' ? '' : `?size=${size}`}`),
  /** 미리보기는 캐시하지 않으므로 단계마다 주소를 바꿔 새 프레임을 받는다. */
  previewUrl: (id: string, step = 0) => url(`${API.jobs}/${id}/preview?s=${step}`),
  engineInputs: (engineId: string) =>
    call(v.object({ inputs: v.array(v.string()) }), `/api/engines/${encodeURIComponent(engineId)}/inputs`),
  createBackup: async (includeVault: boolean): Promise<Blob> => {
    const res = await fetch(url(`/api/backup?vault=${includeVault ? '1' : '0'}`), { method: 'POST' });
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  },
  previewBackup: async (file: Blob) => {
    const buf = await file.arrayBuffer();
    return call(BackupPreviewDto, '/api/backup/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: buf,
    });
  },
  restoreBackup: async (file: Blob, mode: 'merge' | 'replace') => {
    const buf = await file.arrayBuffer();
    return call(BackupResultDto, `/api/backup/restore?mode=${mode}`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: buf,
    });
  },
  exportAssets: async (ids: string[]): Promise<Blob> => {
    const res = await fetch(url('/api/assets/export'), json('POST', { ids }));
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  },
};
