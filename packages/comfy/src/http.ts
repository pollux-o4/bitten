import type { ComfyPort, EngineHealth, GenParams, ImageRef, RunState } from '@bitten/domain';
import { MODEL_PRESETS } from './templates.ts';

export interface ComfyHttpOptions {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
}

interface SystemStatsResponse {
  readonly devices?: ReadonlyArray<{ readonly name?: string }>;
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
        const device = stats.devices?.[0]?.name;
        return { state: 'up', ...(device ? { device } : {}), queue: count };
      } catch {
        return { state: 'down', queue: 0 };
      }
    },

    async submit(model: string, params: GenParams): Promise<string> {
      const preset = MODEL_PRESETS[model];
      if (!preset) throw new Error(`Unknown model preset: ${model}`);
      const graph = preset.build({ ...params, prefix: `bitten/${opts.id}` });
      const res = await doFetch(`${base}/prompt`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: graph, client_id: 'bitten' }),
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
        return { status: 'done', progress: 1, images };
      }

      const queue = await getJson<QueueResponse>('/queue');
      if (hasId(queue.queue_pending, promptId)) {
        return { status: 'queued', progress: 0, images: [] };
      }
      return { status: 'running', progress: 0.5, images: [] };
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

    async models(): Promise<readonly string[]> {
      const info = await getJson<{
        UNETLoader?: { input?: { required?: { unet_name?: ReadonlyArray<ReadonlyArray<string>> } } };
      }>('/object_info/UNETLoader');
      const available = new Set(info.UNETLoader?.input?.required?.unet_name?.[0] ?? []);
      return Object.values(MODEL_PRESETS)
        .filter((p) => available.has(p.unetName))
        .map((p) => p.id);
    },
  };
}
