import {
  API,
  ASSIST_PROBE_TIMEOUT_MS,
  AssetDto,
  type AssetFileSize,
  type AssetIdsDto,
  AssetListItemDto,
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
  DiscoveredEngineDto,
  EngineConfigDto,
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
  OfficialModelSize,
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
  RunnableDto,
  type SaveLayoutDto,
  SpaceDto,
  StorageDto,
  UploadDto,
  UsageDto,
  type VaultCheckRecoveryDto,
  type VaultResetPinDto,
  type VaultSetupDto,
  VaultStatusDto,
  type VaultUnlockDto,
  type WorkflowActDto,
  WorkflowActResultDto,
  WorkflowDetailDto,
  WorkflowDto,
} from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';
import { events, request, send, url, wireInit } from './http';

const HEALTH_TIMEOUT_MS = 4000;
const ASSIST_WAIT_MS = ASSIST_PROBE_TIMEOUT_MS + 2000;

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
  // 204는 본문이 없음.
  return v.parse(schema, res.status === 204 ? undefined : await res.json());
}

const remove = async (path: string): Promise<void> => {
  await send(path, { method: 'DELETE' }, (status) => t('error.delete.failed', { status }));
};
const blob = async (path: string, init: RequestInit): Promise<Blob> => (await send(path, init)).blob();

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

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
  // MCP-001
  mcpStatus: () => request<McpStatusDto>(API.mcpStatus),
  // LIC-001 · REP-001
  plan: () => call(PlanDto, API.plan),
  patchPlan: (req: PatchPlanDto) => call(PlanDto, API.plan, json('PUT', req)),
  // ASSIST-001
  assist: () => call(AssistSettingsDto, API.assist),
  patchAssist: (req: PatchAssistDto) => call(AssistSettingsDto, API.assist, json('PUT', req), ASSIST_WAIT_MS),
  // ASSIST-003
  createAssistLink: (req: CreateAssistLinkDto) =>
    call(AssistLinkDto, API.assistLinks, json('POST', req), ASSIST_WAIT_MS),
  patchAssistLink: (id: string, req: PatchAssistLinkDto) =>
    call(AssistLinkDto, apiPath(API.assistLink, { id }), json('PATCH', req), ASSIST_WAIT_MS),
  removeAssistLink: (id: string) => remove(apiPath(API.assistLink, { id })),
  probeAssist: (req: AssistProbeDto) => call(AssistProbeResultDto, API.assistProbe, json('POST', req), ASSIST_WAIT_MS),
  assistChat: (req: AssistChatDto, signal: AbortSignal) =>
    events(
      AssistEvent,
      API.assistChat,
      wireInit('POST', 'assistChatWire', req).then((i) => ({
        ...i,
        signal,
      })),
    ),
  modelKinds: () => call(v.array(ModelKindDto), API.modelKinds),
  modelFiles: (query: Partial<ModelFileQuery>) => {
    const qs = new URLSearchParams();
    for (const [k, val] of Object.entries(query)) if (val !== undefined && val !== '') qs.set(k, String(val));
    return call(ModelFilePageDto, `${API.modelFiles}?${qs}`);
  },
  upload: (file: Blob) =>
    call(UploadDto, API.uploads, { method: 'POST', body: file, headers: { 'content-type': file.type } }),
  workflows: () => call(v.array(WorkflowDto), API.workflows),
  workflow: (id: string) => call(WorkflowDetailDto, apiPath(API.workflow, { workflowId: id })),
  importWorkflow: (file: File) =>
    call(WorkflowDetailDto, `${API.workflowImport}?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      body: file,
      headers: { 'content-type': 'application/octet-stream' },
    }),
  patchWorkflow: (id: string, req: PatchWorkflowDto) =>
    call(WorkflowDetailDto, apiPath(API.workflow, { workflowId: id }), json('PATCH', req)),
  workflowAct: (id: string, req: WorkflowActDto) =>
    call(WorkflowActResultDto, apiPath(API.workflowAct, { workflowId: id }), json('POST', req)),
  workflowOptions: (id: string, values: Record<string, unknown>) =>
    call(WorkflowDetailDto, apiPath(API.workflowOptions, { workflowId: id }), json('POST', { values })),
  arrangeWorkflow: (id: string) => call(PlacementDto, apiPath(API.workflowArrange, { workflowId: id })),
  saveLayout: (id: string, req: SaveLayoutDto) =>
    call(WorkflowDetailDto, apiPath(API.workflowLayout, { workflowId: id }), json('PUT', req)),
  duplicateWorkflow: (id: string) =>
    call(WorkflowDetailDto, apiPath(API.workflowDuplicate, { workflowId: id }), { method: 'POST' }),
  removeWorkflow: (id: string) => remove(apiPath(API.workflow, { workflowId: id })),
  createWorkflowFolder: (req: CreateWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('POST', req)),
  renameWorkflowFolder: (req: PatchWorkflowFolderDto) => call(v.undefined(), API.workflowFolders, json('PATCH', req)),
  removeWorkflowFolder: (path: string) => remove(`${API.workflowFolders}?path=${encodeURIComponent(path)}`),
  runWorkflow: (id: string, req: RunDto) =>
    call(v.array(JobDto), apiPath(API.workflowRun, { workflowId: id }), json('POST', req)),
  usage: () => call(UsageDto, API.usage),
  cancelShareJob: (id: string) => call(v.undefined(), apiPath(API.shareJobCancel, { id }), { method: 'POST' }),
  runnable: (id: string, engine?: string) =>
    call(
      RunnableDto,
      `${apiPath(API.runnable, { workflowId: id })}${engine ? `?engine=${encodeURIComponent(engine)}` : ''}`,
    ),
  customs: () => call(v.array(CustomDto), API.customs),
  createCustom: (req: CreateCustomDto) => call(CustomDto, API.customs, json('POST', req)),
  patchCustom: (id: string, req: PatchCustomDto) => call(CustomDto, apiPath(API.custom, { id }), json('PATCH', req)),
  runCustom: (id: string, req: RunDto) => call(v.array(JobDto), apiPath(API.customRun, { id }), json('POST', req)),
  removeCustom: (id: string) => remove(apiPath(API.custom, { id })),
  cancel: (id: string) => call(JobDto, apiPath(API.jobCancel, { id }), { method: 'POST' }),
  assets: (location: AssetLocation = 'library') =>
    call(v.array(AssetListItemDto), `${API.assets}?location=${location}`),
  patch: (id: string, body: PatchAssetDto) => call(AssetDto, apiPath(API.asset, { id }), json('PATCH', body)),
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
  modelLink: (engineId: string, dto: ModelLinkDto) =>
    call(v.unknown(), apiPath(API.modelLinks, { id: engineId }), json('PUT', dto)),
  eventsUrl: () => url(API.events),
  officialSizes: (engineId: string, path: string) =>
    call(v.array(OfficialModelSize), apiPath(API.officialSizes, { id: engineId }), json('POST', { path })),
  officialThumbUrl: (engineId: string, file: string) => url(apiPath(API.officialThumb, { id: engineId, file })),
  fileUrl: (id: string, size: AssetFileSize = 'original') =>
    url(`${apiPath(API.assetFile, { id })}${size === 'original' ? '' : `?size=${size}`}`),
  // 미리보기는 캐시하지 않으므로 단계마다 주소를 바꿈.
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
