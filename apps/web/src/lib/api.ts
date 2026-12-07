// host API 클라이언트. 응답은 contracts 스키마로 검증한다(경계에서 한 번).
import {
  API,
  AssetDto,
  type CreateCustomDto,
  type CreateEngineDto,
  type CreateJobDto,
  CustomDto,
  DiscoveredEngineDto,
  EngineConfigDto,
  HealthDto,
  JobDto,
  ModelDto,
  ModelFilePageDto,
  ModelKindDto,
  type PatchAssetDto,
  type PatchCustomDto,
  type PatchEngineDto,
  type PatchWorkflowDto,
  PlacementDto,
  type RunDto,
  type SaveLayoutDto,
  StorageDto,
  UploadDto,
  WorkflowDetailDto,
  WorkflowDto,
} from '@bitten/contracts';
import * as v from 'valibot';
import { activeBaseUrl } from './hosts';

export interface ModelFileQuery {
  readonly kind?: string;
  readonly q?: string;
  readonly offset?: number;
  readonly limit?: number;
}

const url = (path: string) => `${activeBaseUrl()}${path}`;

const HEALTH_TIMEOUT_MS = 4000;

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
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `요청 실패 (${res.status})`);
  }
  return v.parse(schema, await res.json());
}

async function remove(path: string): Promise<void> {
  const res = await fetch(url(path), { method: 'DELETE' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `삭제하지 못했어요 (${res.status})`);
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
  modelKinds: () => call(v.array(ModelKindDto), API.modelKinds),
  /** HOST-003: 종류·검색어로 거른 모델 파일 한 쪽. 빈 값은 보내지 않는다. */
  modelFiles: (query: ModelFileQuery) => {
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
  runWorkflow: (id: string, req: RunDto) => call(v.array(JobDto), `${wf(id)}/run`, json('POST', req)),
  customs: () => call(v.array(CustomDto), API.customs),
  createCustom: (req: CreateCustomDto) => call(CustomDto, API.customs, json('POST', req)),
  patchCustom: (id: string, req: PatchCustomDto) => call(CustomDto, `${API.customs}/${id}`, json('PATCH', req)),
  runCustom: (id: string, req: RunDto) => call(v.array(JobDto), `${API.customs}/${id}/run`, json('POST', req)),
  remove,
  cancel: (id: string) => call(JobDto, `${API.jobs}/${id}/cancel`, { method: 'POST' }),
  assets: () => call(v.array(AssetDto), API.assets),
  patch: (id: string, body: PatchAssetDto) => call(AssetDto, `${API.assets}/${id}`, json('PATCH', body)),
  hide: (id: string) => remove(`${API.assets}/${id}`),
  restore: (id: string) => call(AssetDto, `${API.assets}/${id}/restore`, { method: 'POST' }),
  eventsUrl: () => url(API.events),
  fileUrl: (id: string) => url(`${API.assets}/${id}/file`),
  /** 미리보기는 캐시하지 않으므로 단계마다 주소를 바꿔 새 프레임을 받는다. */
  previewUrl: (id: string, step = 0) => url(`${API.jobs}/${id}/preview?s=${step}`),
};
