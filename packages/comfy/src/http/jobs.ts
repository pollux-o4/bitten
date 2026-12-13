// 작업 넣기·관측·취소·결과(JOB·GEN·EDIT).
import {
  type ApiGraph,
  type ComfyPort,
  type ImageRef,
  PromptRejected,
  progressOf,
  type RunState,
} from '@bitten/domain';
import { createLiveFeed, type SocketFactory } from '../live.ts';
import { type ComfyClient, httpError, jsonBody } from './client.ts';
import { rejectionMessage } from './rejection.ts';

export interface QueueResponse {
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

/** 대기열 항목 [번호, prompt_id, ...]의 id 집합. 조회 O(1). */
function idsOf(items: ReadonlyArray<readonly unknown[]> | undefined): ReadonlySet<unknown> {
  return new Set((items ?? []).map((item) => item[1]));
}

const imagesOf = (entry: HistoryEntry) => Object.values(entry.outputs ?? {}).flatMap((out) => out.images ?? []);

/** 응답에 오류가 실렸으면 던진다. id가 없으면 접수 거절(PromptRejected), 있으면 일반 오류. */
function rejectOnErrors(data: PromptResponse): void {
  const hasNodeErrors = data.node_errors !== undefined && Object.keys(data.node_errors).length > 0;
  if (!data.error && !hasNodeErrors) return;
  const msg =
    rejectionMessage(data) ??
    (typeof data.error === 'string' ? data.error : JSON.stringify(data.error ?? data.node_errors));
  if (!data.prompt_id) throw new PromptRejected(msg);
  throw new Error(msg);
}

type JobsPort = Pick<ComfyPort, 'submitGraph' | 'observe' | 'cancel' | 'preview' | 'history' | 'hasNode' | 'forget'>;
const STREAMED_OUTPUT = 'SaveImageWebsocket';

export function createJobs(client: ComfyClient, id: string, socket?: SocketFactory): JobsPort {
  const clientId = `bitten-${id}-${Math.random().toString(36).slice(2, 10)}`;
  const live = createLiveFeed(`${client.base.replace(/^http/, 'ws')}/ws?clientId=${clientId}`, socket);

  async function queue(graph: ApiGraph): Promise<string> {
    live.connect();
    const res = await client.request('/prompt', jsonBody({ prompt: graph, client_id: clientId }));
    if (res.status === 400) {
      const body = await res.json().catch(() => undefined);
      throw new PromptRejected(rejectionMessage(body) ?? 'HTTP 400 /prompt');
    }
    if (!res.ok) throw httpError(res, '/prompt');
    const data = (await res.json()) as PromptResponse;
    rejectOnErrors(data);
    if (!data.prompt_id) throw new Error('Missing prompt_id from /prompt');
    live.capture(
      data.prompt_id,
      Object.keys(graph).filter((k) => graph[k]?.class_type === STREAMED_OUTPUT),
    );
    return data.prompt_id;
  }

  function runningState(id: string): RunState {
    const p = live.progress(id);
    if (!p) return { status: 'running', progress: 0, images: [] };
    return { status: 'running', progress: Math.min(0.99, progressOf(p.step, p.steps)), ...p, images: [] };
  }

  /** 기록에서 끝난 작업의 상태. 기록에도 없으면 undefined(엔진이 모른다). */
  async function finished(id: string): Promise<RunState | undefined> {
    const history = await client.json<Record<string, HistoryEntry>>(`/history/${encodeURIComponent(id)}`);
    const entry = history[id];
    if (!entry) return undefined;
    const streamed = live.streamed(id);
    live.forget(id);
    if (entry.status?.status_str === 'error')
      return { status: 'failed', progress: 0, images: [], error: extractError(entry.status.messages) };
    return { status: 'done', progress: 1, images: imagesOf(entry), ...(streamed ? { streamed } : {}) };
  }

  return {
    submitGraph: (graph) => queue(graph),

    /**
     * 대기열 한 번 + 대기열에 없는 것만 기록 조회: 엔진당 요청 1 + 끝난 작업 수.
     * 대기열을 먼저 읽는다. ComfyUI는 기록을 쓴 뒤 실행 목록에서 빼므로, 대기열에 없으면 기록에 있다(사이 경합 없음).
     */
    async observe(promptIds: readonly string[]): Promise<ReadonlyMap<string, RunState>> {
      const queue = await client.json<QueueResponse>('/queue');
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
      await client.post('/queue', { delete: [promptId] });
      // 다른 작업을 끊지 않도록 대상을 지정한다. prompt_id를 모르는 옛 엔진을 위해 실행 중일 때만 보낸다.
      const queue = await client.json<QueueResponse>('/queue');
      if (idsOf(queue.queue_running).has(promptId)) await client.post('/interrupt', { prompt_id: promptId });
    },

    preview: (promptId) => live.preview(promptId),

    async hasNode(classType) {
      const info = await client.json<Record<string, unknown>>(`/object_info/${encodeURIComponent(classType)}`);
      return Object.hasOwn(info, classType);
    },

    async forget(promptId) {
      await client.post('/history', { delete: [promptId] });
    },

    async history(sinceCursor?: string) {
      const raw = await client.json<Record<string, HistoryEntry>>('/history');
      const entries = Object.entries(raw);
      const start = sinceCursor ? entries.findIndex(([pid]) => pid === sinceCursor) + 1 : 0;
      const slice = start > 0 ? entries.slice(start) : entries;
      const items = slice.flatMap(([promptId, entry]) => {
        if (entry.status?.status_str === 'error') return [];
        const images = imagesOf(entry);
        return images.length > 0 ? [{ promptId, images }] : [];
      });
      const last = entries.at(-1)?.[0];
      return { items, cursor: last ?? sinceCursor };
    },
  };
}
