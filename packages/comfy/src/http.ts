import {
  type ApiGraph,
  type ComfyPort,
  type EditRequest,
  type EngineHealth,
  type GenParams,
  type ImageRef,
  isApiGraph,
  progressOf,
  type RunState,
  toGB,
  type WorkflowFile,
} from '@bitten/domain';
import { choicesOf } from './choices.ts';
import { createLiveFeed, type SocketFactory } from './live.ts';
import type { ObjectInfo } from './object-info.ts';
import { toPrompt as buildPrompt, nodeWidgets, type UiWorkflow } from './prompt.ts';
import { TASKS } from './tasks.ts';
import { MODEL_PRESETS, presetFiles } from './templates.ts';

export interface ComfyHttpOptions {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
  /** 진행 웹소켓 생성기(JOB-002). 기본은 전역 WebSocket. */
  readonly socket?: SocketFactory;
}

type LoaderInputSpec =
  | readonly [readonly string[], ...unknown[]]
  | readonly ['COMBO', { readonly options?: readonly string[] }, ...unknown[]];
type LoaderInfo = Record<string, { input?: { required?: Record<string, LoaderInputSpec> } }>;

interface SystemStatsResponse {
  readonly system?: {
    readonly os?: string;
    readonly ram_total?: number;
    readonly comfyui_version?: string;
    readonly argv?: readonly string[];
  };
  readonly devices?: ReadonlyArray<{
    readonly name?: string;
    readonly index?: number;
    readonly vram_total?: number;
    readonly vram_free?: number;
  }>;
}

/**
 * HOST-004: 인스턴스 지문. 프로세스가 살아 있는 동안 변하지 않는 값만 쓴다(여유 메모리·대기열 제외).
 * 실행 인자(포트 포함)가 들어가므로 같은 PC의 다른 ComfyUI끼리는 갈린다.
 */
export function instanceOf(stats: SystemStatsResponse): string | undefined {
  const s = stats.system;
  if (!s?.argv) return undefined;
  const devices = (stats.devices ?? []).map((d) => [d.name, d.index, d.vram_total]);
  return JSON.stringify([s.os, s.ram_total, s.comfyui_version, s.argv, devices]);
}

interface QueueResponse {
  readonly queue_running?: ReadonlyArray<readonly unknown[]>;
  readonly queue_pending?: ReadonlyArray<readonly unknown[]>;
}

interface PromptResponse {
  readonly prompt_id?: string;
  readonly error?: unknown;
  readonly node_errors?: Record<string, unknown>;
}

interface HistoryEntry {
  readonly status?: {
    readonly status_str?: string;
    readonly messages?: ReadonlyArray<unknown>;
  };
  readonly outputs?: Record<string, { readonly images?: ReadonlyArray<ImageRef> }>;
}

const normPath = (p: string) => p.replaceAll('\\', '/');

function extractError(messages: ReadonlyArray<unknown> | undefined): string {
  if (!messages || messages.length === 0) return 'ComfyUI execution failed';
  return messages.map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('; ');
}

/** 대기열 항목 [번호, prompt_id, ...]의 id 집합. 조회 O(1). */
function idsOf(items: ReadonlyArray<readonly unknown[]> | undefined): ReadonlySet<unknown> {
  return new Set((items ?? []).map((item) => item[1]));
}

const FOLDER_KINDS_MAX = 64;
const FOLDER_PATHS_MAX = 128;
/** HOST-003: 종류 하나에서 받는 파일 이름 상한. */
const MODEL_FILES_MAX = 2000;

/** 종류 폴더 기준 상대 경로만(절대 경로·`..`·NUL 없음), 1024자 이하. host가 폴더와 이어 붙여 읽으므로 밖으로 나가지 못하게. */
function isRelativeModelName(item: unknown): item is string {
  if (typeof item !== 'string' || !item || item.length > 1024 || item.includes('\0')) return false;
  if (item.startsWith('/') || item.startsWith('\\') || /^[A-Za-z]:/.test(item)) return false;
  return !item.split(/[\\/]/).some((seg) => seg === '..' || seg === '');
}

/** POSIX(`/x`)·Windows(`C:\\x`, `C:/x`) 절대 경로만, 1024자 이하, NUL 없음. */
function isAbsoluteModelPath(item: unknown): item is string {
  return (
    typeof item === 'string' &&
    item.length <= 1024 &&
    !item.includes('\0') &&
    (item.startsWith('/') || /^[A-Za-z]:[\\/]/.test(item))
  );
}
/** 엔진이 응답하지 않을 때 조정 루프가 멈추지 않도록 모든 요청에 거는 기본 시간 제한. */
const REQUEST_TIMEOUT_MS = 30_000;

/** ComfyUI HTTP API 어댑터. */
export function createComfyHttp(opts: ComfyHttpOptions): ComfyPort {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const rawFetch = opts.fetch ?? globalThis.fetch;
  const doFetch = (url: string, init?: RequestInit) =>
    rawFetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  const clientId = `bitten-${opts.id}-${Math.random().toString(36).slice(2, 10)}`;
  const live = createLiveFeed(`${base.replace(/^http/, 'ws')}/ws?clientId=${clientId}`, opts.socket);
  const loaderFiles = async (node: string, input: string) => {
    const info = await getJson<LoaderInfo>(`/object_info/${node}`);
    const spec = info[node]?.input?.required?.[input];
    const files = Array.isArray(spec?.[0])
      ? spec[0]
      : spec?.[0] === 'COMBO' && Array.isArray(spec[1]?.options)
        ? spec[1].options
        : [];
    return new Set(files.filter((x): x is string => typeof x === 'string').map(normPath));
  };

  const prefix = `bitten/${opts.id}`;
  let cachedInfo: Promise<ObjectInfo> | undefined;
  const userdataKey = (path: string) => encodeURIComponent(`workflows/${path}`);
  async function queue(graph: unknown): Promise<string> {
    live.connect();
    const res = await doFetch(`${base}/prompt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: graph, client_id: clientId }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} /prompt`);
    const data = (await res.json()) as PromptResponse;
    const hasNodeErrors = data.node_errors !== undefined && Object.keys(data.node_errors).length > 0;
    if (data.error || hasNodeErrors) {
      const msg = typeof data.error === 'string' ? data.error : JSON.stringify(data.error ?? data.node_errors);
      throw new Error(msg);
    }
    if (!data.prompt_id) throw new Error('Missing prompt_id from /prompt');
    return data.prompt_id;
  }

  async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await doFetch(`${base}${path}`, signal ? { signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
    return (await res.json()) as T;
  }

  /** 상태를 바꾸는 요청. 엔진이 받아들였는지 확인한다. */
  async function post(path: string, body: unknown): Promise<void> {
    const res = await doFetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  }

  function runningState(id: string): RunState {
    const p = live.progress(id);
    if (!p) return { status: 'running', progress: 0, images: [] };
    return { status: 'running', progress: Math.min(0.99, progressOf(p.step, p.steps)), ...p, images: [] };
  }

  /** 기록에서 끝난 작업의 상태. 기록에도 없으면 undefined(엔진이 모른다). */
  async function finished(id: string): Promise<RunState | undefined> {
    const history = await getJson<Record<string, HistoryEntry>>(`/history/${encodeURIComponent(id)}`);
    const entry = history[id];
    if (!entry) return undefined;
    live.forget(id);
    if (entry.status?.status_str === 'error')
      return { status: 'failed', progress: 0, images: [], error: extractError(entry.status.messages) };
    const images = Object.values(entry.outputs ?? {}).flatMap((out) => out.images ?? []);
    return { status: 'done', progress: 1, images };
  }

  return {
    id: opts.id,
    label: opts.label,

    async health(): Promise<EngineHealth> {
      try {
        const stats = await getJson<SystemStatsResponse>('/system_stats', AbortSignal.timeout(2000));
        const queue = await getJson<QueueResponse>('/queue', AbortSignal.timeout(2000));
        const count = (queue.queue_running?.length ?? 0) + (queue.queue_pending?.length ?? 0);
        const dev = stats.devices?.[0];
        const device = dev?.name;
        const vram =
          dev?.vram_total && dev.vram_free !== undefined
            ? { used: toGB(dev.vram_total - dev.vram_free), total: toGB(dev.vram_total) }
            : undefined;
        const instance = instanceOf(stats);
        return {
          state: 'up',
          ...(device ? { device } : {}),
          queue: count,
          ...(vram ? { vram } : {}),
          ...(instance ? { instance } : {}),
        };
      } catch {
        return { state: 'down', queue: 0 };
      }
    },

    async submit(model: string, params: GenParams): Promise<string> {
      const preset = MODEL_PRESETS[model];
      if (!preset) throw new Error(`Unknown model preset: ${model}`);
      return queue(preset.build({ ...params, prefix }));
    },

    async submitEdit(req: EditRequest): Promise<string> {
      const task = TASKS[req.task];
      if (!task) throw new Error(`Unknown task: ${req.task}`);
      return queue(task.build({ ...req, prefix }));
    },

    submitGraph: (graph) => queue(graph),

    async upload(bytes: Uint8Array, name: string): Promise<string> {
      const form = new FormData();
      form.set('image', new Blob([bytes as Uint8Array<ArrayBuffer>]), name);
      form.set('subfolder', 'bitten');
      form.set('type', 'input');
      form.set('overwrite', 'true');
      const res = await doFetch(`${base}/upload/image`, { method: 'POST', body: form });
      if (!res.ok) throw new Error(`HTTP ${res.status} /upload/image`);
      const data = (await res.json()) as { name: string; subfolder?: string };
      return data.subfolder ? `${data.subfolder}/${data.name}` : data.name;
    },

    async inputExists(name: string): Promise<boolean> {
      const slash = name.lastIndexOf('/');
      const q = new URLSearchParams({
        type: 'input',
        filename: slash >= 0 ? name.slice(slash + 1) : name,
        ...(slash >= 0 ? { subfolder: name.slice(0, slash) } : {}),
      });
      const res = await doFetch(`${base}/view?${q}`);
      return res.ok;
    },

    listInputs: async () => [...(await loaderFiles('LoadImage', 'image'))],

    async tasks(): Promise<readonly string[]> {
      const list = Object.values(TASKS);
      const [models, loras, nodes] = await Promise.all([
        this.models(),
        loaderFiles('LoraLoaderModelOnly', 'lora_name'),
        Promise.all(
          [...new Set(list.flatMap((t) => t.nodes))].map(
            async (n) =>
              [n, n in (await getJson<Record<string, unknown>>(`/object_info/${n}`).catch(() => ({})))] as const,
          ),
        ),
      ]);
      const has = new Map(nodes);
      return list
        .filter((t) => models.includes(t.model) && loras.has(normPath(t.lora)) && t.nodes.every((n) => has.get(n)))
        .map((t) => t.id);
    },

    /**
     * 대기열 한 번 + 대기열에 없는 것만 기록 조회: 엔진당 요청 1 + 끝난 작업 수.
     * 대기열을 먼저 읽는다. ComfyUI는 기록을 쓴 뒤 실행 목록에서 빼므로, 대기열에 없으면 기록에 있다(사이 경합 없음).
     */
    async observe(promptIds: readonly string[]): Promise<ReadonlyMap<string, RunState>> {
      const queue = await getJson<QueueResponse>('/queue');
      const pending = idsOf(queue.queue_pending);
      const running = idsOf(queue.queue_running);
      const seen = await Promise.all(
        promptIds.map(async (id): Promise<[string, RunState | undefined]> => {
          if (pending.has(id)) return [id, { status: 'queued', progress: 0, images: [] }];
          if (running.has(id)) return [id, runningState(id)];
          return [id, await finished(id)];
        }),
      );
      return new Map(seen.filter((e): e is [string, RunState] => e[1] !== undefined));
    },

    async cancel(promptId: string): Promise<void> {
      await post('/queue', { delete: [promptId] });
      // 다른 작업을 끊지 않도록 대상을 지정한다. prompt_id를 모르는 옛 엔진을 위해 실행 중일 때만 보낸다.
      const queue = await getJson<QueueResponse>('/queue');
      if (idsOf(queue.queue_running).has(promptId)) await post('/interrupt', { prompt_id: promptId });
    },

    async image(ref: ImageRef): Promise<Uint8Array> {
      const q = new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type });
      const res = await doFetch(`${base}/view?${q.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} /view`);
      return new Uint8Array(await res.arrayBuffer());
    },

    preview: (promptId) => live.preview(promptId),

    async models(): Promise<readonly string[]> {
      const [unet, clip, vae] = await Promise.all([
        loaderFiles('UNETLoader', 'unet_name'),
        loaderFiles('CLIPLoader', 'clip_name'),
        loaderFiles('VAELoader', 'vae_name'),
      ]);
      return Object.values(MODEL_PRESETS)
        .filter((p) => {
          const f = presetFiles(p);
          return unet.has(normPath(f.unet)) && clip.has(normPath(f.clip)) && vae.has(normPath(f.vae));
        })
        .map((p) => p.id);
    },

    async folderPaths(): Promise<Readonly<Record<string, readonly string[]>>> {
      const raw = await getJson<Record<string, unknown>>('/internal/folder_paths', AbortSignal.timeout(2000));
      const out: Record<string, readonly string[]> = {};
      let total = 0;
      // 엔진 응답은 신뢰하지 않는다: 종류·경로 수에 상한을 두고 절대 경로만 받는다(host 자원 보호).
      for (const [kind, value] of Object.entries(raw).slice(0, FOLDER_KINDS_MAX)) {
        if (!Array.isArray(value)) continue;
        // ComfyUI 버전에 따라 [경로...] 또는 [[경로...], [확장자...]] 형태가 온다.
        const paths = (Array.isArray(value[0]) ? value[0] : value)
          .filter(isAbsoluteModelPath)
          .slice(0, Math.max(0, FOLDER_PATHS_MAX - total))
          .map(normPath);
        total += paths.length;
        if (paths.length) out[kind] = paths;
      }
      return out;
    },

    async modelFiles(kind: string): Promise<readonly string[]> {
      const raw = await getJson<unknown>(`/models/${encodeURIComponent(kind)}`, AbortSignal.timeout(5000));
      if (!Array.isArray(raw)) throw new Error(`invalid /models/${kind}`);
      return raw.slice(0, MODEL_FILES_MAX).filter(isRelativeModelName);
    },

    async workflowFiles(): Promise<readonly WorkflowFile[]> {
      const res = await doFetch(`${base}/api/userdata?dir=workflows&recurse=true&full_info=true`);
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`HTTP ${res.status} /api/userdata`);
      return (await res.json()) as WorkflowFile[];
    },

    readWorkflow: (path) => getJson(`/api/userdata/${userdataKey(path)}`),

    async writeWorkflow(path: string, data: unknown, overwrite: boolean): Promise<void> {
      const res = await doFetch(`${base}/api/userdata/${userdataKey(path)}?overwrite=${overwrite}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.status === 409) throw new Error('exists');
      if (!res.ok) throw new Error(`HTTP ${res.status} /api/userdata`);
    },

    async moveWorkflow(from: string, to: string): Promise<void> {
      const res = await doFetch(`${base}/api/userdata/${userdataKey(from)}/move/${userdataKey(to)}?overwrite=false`, {
        method: 'POST',
      });
      if (res.status === 409) throw new Error('exists');
      if (!res.ok) throw new Error(`HTTP ${res.status} /api/userdata/move`);
    },

    async removeWorkflow(path: string): Promise<void> {
      const res = await doFetch(`${base}/api/userdata/${userdataKey(path)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status} /api/userdata`);
    },

    async toPrompt(wf: unknown) {
      cachedInfo ??= getJson<ObjectInfo>('/object_info');
      if (isApiGraph(wf)) {
        const prompt = wf as ApiGraph;
        const info = await cachedInfo.catch(() => undefined);
        return { prompt, notes: [], ...(info ? { choices: choicesOf(prompt, info) } : {}) };
      }
      const info = await cachedInfo;
      const res = buildPrompt(wf as UiWorkflow, info);
      return { ...res, choices: choicesOf(res.prompt, info) };
    },

    async describe(wf: unknown) {
      if (isApiGraph(wf)) return {};
      cachedInfo ??= getJson<ObjectInfo>('/object_info');
      return nodeWidgets(wf as UiWorkflow, await cachedInfo);
    },

    async history(sinceCursor?: string) {
      const raw = await getJson<Record<string, HistoryEntry>>('/history');
      const entries = Object.entries(raw);
      const start = sinceCursor ? entries.findIndex(([pid]) => pid === sinceCursor) + 1 : 0;
      const slice = start > 0 ? entries.slice(start) : entries;
      const items = slice.flatMap(([promptId, entry]) => {
        if (entry.status?.status_str === 'error') return [];
        const images = Object.values(entry.outputs ?? {}).flatMap((out) => out.images ?? []);
        return images.length > 0 ? [{ promptId, images }] : [];
      });
      const last = entries.at(-1)?.[0];
      return { items, cursor: last ?? sinceCursor };
    },
  };
}
