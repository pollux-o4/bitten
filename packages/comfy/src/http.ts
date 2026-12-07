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
import type { ObjectInfo } from './layout.ts';
import { createLiveFeed, type SocketFactory } from './live.ts';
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

type LoaderInfo = Record<string, { input?: { required?: Record<string, ReadonlyArray<ReadonlyArray<string>>> } }>;

interface SystemStatsResponse {
  readonly devices?: ReadonlyArray<{
    readonly name?: string;
    readonly vram_total?: number;
    readonly vram_free?: number;
  }>;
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

function extractError(messages: ReadonlyArray<unknown> | undefined): string {
  if (!messages || messages.length === 0) return 'ComfyUI execution failed';
  return messages.map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('; ');
}

function hasId(items: ReadonlyArray<readonly unknown[]> | undefined, promptId: string): boolean {
  return (items ?? []).some((item) => item[1] === promptId);
}

/** ComfyUI HTTP API 어댑터. */
export function createComfyHttp(opts: ComfyHttpOptions): ComfyPort {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const doFetch = opts.fetch ?? globalThis.fetch;
  const clientId = `bitten-${opts.id}-${Math.random().toString(36).slice(2, 10)}`;
  const live = createLiveFeed(`${base.replace(/^http/, 'ws')}/ws?clientId=${clientId}`, opts.socket);
  const loaderFiles = async (node: string, input: string) => {
    const info = await getJson<LoaderInfo>(`/object_info/${node}`);
    return new Set(info[node]?.input?.required?.[input]?.[0] ?? []);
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
        return { state: 'up', ...(device ? { device } : {}), queue: count, ...(vram ? { vram } : {}) };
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
        .filter((t) => models.includes(t.model) && loras.has(t.lora) && t.nodes.every((n) => has.get(n)))
        .map((t) => t.id);
    },

    async run(promptId: string): Promise<RunState> {
      const history = await getJson<Record<string, HistoryEntry>>(`/history/${encodeURIComponent(promptId)}`);
      const entry = history[promptId];
      if (entry) {
        const statusStr = entry.status?.status_str;
        if (statusStr === 'error') {
          return { status: 'failed', progress: 0, images: [], error: extractError(entry.status?.messages) };
        }
        const images: ImageRef[] = [];
        for (const out of Object.values(entry.outputs ?? {})) {
          if (out.images) images.push(...out.images);
        }
        live.forget(promptId);
        return { status: 'done', progress: 1, images };
      }

      const queue = await getJson<QueueResponse>('/queue');
      if (hasId(queue.queue_pending, promptId)) {
        return { status: 'queued', progress: 0, images: [] };
      }
      const p = live.progress(promptId);
      if (!p) return { status: 'running', progress: 0, images: [] };
      return { status: 'running', progress: Math.min(0.99, progressOf(p.step, p.steps)), ...p, images: [] };
    },

    async cancel(promptId: string): Promise<void> {
      await doFetch(`${base}/queue`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ delete: [promptId] }),
      });
      // 다른 작업을 끊지 않도록, 지금 실행 중인 것이 이 작업일 때만 interrupt한다.
      const queue = await getJson<QueueResponse>('/queue');
      if (hasId(queue.queue_running, promptId)) await doFetch(`${base}/interrupt`, { method: 'POST' });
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
          return unet.has(f.unet) && clip.has(f.clip) && vae.has(f.vae);
        })
        .map((p) => p.id);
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
  };
}
