import {
  type ApiGraph,
  BITTEN_STREAM,
  type ComfyPort,
  executionErrorText,
  type ImageRef,
  isApiGraph,
  PROBE_PREFIX,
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
  /** [번호, promptId, 그래프, …] */
  readonly prompt?: readonly unknown[];
  readonly status?: {
    readonly status_str?: string;
    readonly messages?: ReadonlyArray<unknown>;
  };
  readonly outputs?: Record<
    string,
    {
      readonly images?: ReadonlyArray<ImageRef>;
      readonly audio?: ReadonlyArray<ImageRef>;
      readonly text?: ReadonlyArray<unknown>;
    }
  >;
}

function extractError(messages: ReadonlyArray<unknown> | undefined): string {
  if (!messages || messages.length === 0) return 'ComfyUI execution failed';
  return (
    executionErrorText(messages) ?? messages.map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('; ')
  );
}

function idsOf(items: ReadonlyArray<readonly unknown[]> | undefined): ReadonlySet<unknown> {
  return new Set((items ?? []).map((item) => item[1]));
}

/** 결과 파일 참조: 그림과 소리(GAL-001 7, SaveAudio 계열은 `audio`). 미리보기(temp)는 결과가 아니다. */
const imagesOf = (entry: HistoryEntry) =>
  Object.values(entry.outputs ?? {}).flatMap((out) => [
    ...(out.images ?? []),
    ...(out.audio ?? []).filter((a) => a.type !== 'temp'),
  ]);

/** GEN-001 실제 프롬프트: 탐침 노드가 받은 글(PreviewAny ui.text). */
const nodeTexts = (entry: HistoryEntry): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(entry.outputs ?? {})
      .map(([id, out]) => [id, (out.text ?? []).filter((t): t is string => typeof t === 'string')] as const)
      .filter(([, t]) => t.length > 0),
  );

const textsOf = (entry: HistoryEntry) =>
  Object.entries(entry.outputs ?? {}).flatMap(([id, out]) =>
    id.startsWith(PROBE_PREFIX) ? (out.text ?? []).filter((t): t is string => typeof t === 'string') : [],
  );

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
// SHARE-008 · ADR-0034
const STREAMED_OUTPUTS = new Set(['SaveImageWebsocket', BITTEN_STREAM]);
const streamedNodes = (graph: ApiGraph) =>
  Object.keys(graph).filter((k) => STREAMED_OUTPUTS.has(graph[k]?.class_type ?? ''));

export function createJobs(client: ComfyClient, id: string, socket?: SocketFactory, openTimeoutMs = 5_000): JobsPort {
  // ComfyUI는 clientId당 소켓 하나만 유지하므로 인스턴스별 고유 ID 필요
  const clientId = `bitten-${id}-${Math.random().toString(36).slice(2, 10)}`;
  const awaiting = new Map<string, number>();
  const streamGraceMs = 15_000;
  const live = createLiveFeed(`${client.base.replace(/^http/, 'ws')}/ws?clientId=${clientId}`, socket);

  function recapture(items: ReadonlyArray<readonly unknown[]> | undefined): void {
    for (const [, pid, graph] of items ?? []) {
      if (typeof pid !== 'string' || live.captured(pid) || typeof graph !== 'object' || !graph) continue;
      live.capture(pid, streamedNodes(graph as ApiGraph));
    }
  }

  async function queue(graph: ApiGraph): Promise<string> {
    const outputs = streamedNodes(graph);
    if (outputs.length) await live.ready(openTimeoutMs);
    else live.connect();
    const res = await client.request('/prompt', jsonBody({ prompt: graph, client_id: clientId }));
    if (res.status === 400) {
      const body = await res.json().catch(() => undefined);
      throw new PromptRejected(rejectionMessage(body) ?? 'HTTP 400 /prompt');
    }
    if (!res.ok) throw httpError(res, '/prompt');
    const data = (await res.json()) as PromptResponse;
    rejectOnErrors(data);
    if (!data.prompt_id) throw new Error('Missing prompt_id from /prompt');
    live.capture(data.prompt_id, outputs);
    return data.prompt_id;
  }

  function runningState(id: string): RunState {
    const p = live.progress(id);
    if (!p) return { status: 'running', progress: 0, images: [] };
    return { status: 'running', progress: Math.min(0.99, progressOf(p.step, p.steps)), ...p, images: [] };
  }

  async function finished(id: string): Promise<RunState | undefined> {
    const history = await client.json<Record<string, HistoryEntry>>(`/history/${encodeURIComponent(id)}`);
    const entry = history[id];
    if (!entry) return undefined;
    // ComfyUI는 기록을 쓴 뒤 결과 프레임을 이벤트 루프로 보내므로 종료 메시지까지 대기
    if (live.captured(id) && !live.ended(id)) {
      const since = awaiting.get(id) ?? Date.now();
      awaiting.set(id, since);
      if (Date.now() - since < streamGraceMs) return runningState(id);
    }
    awaiting.delete(id);
    const streamed = live.streamed(id);
    live.forget(id);
    if (entry.status?.status_str === 'error')
      return { status: 'failed', progress: 0, images: [], error: extractError(entry.status.messages) };
    const texts = textsOf(entry);
    return {
      status: 'done',
      progress: 1,
      images: imagesOf(entry),
      ...(streamed ? { streamed } : {}),
      ...(texts.length ? { texts } : {}),
    };
  }

  return {
    submitGraph: (graph) => queue(graph),

    async observe(promptIds: readonly string[]): Promise<ReadonlyMap<string, RunState>> {
      const queue = await client.json<QueueResponse>('/queue');
      live.connect();
      recapture(queue.queue_running);
      recapture(queue.queue_pending);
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
      // 다른 작업 중단을 막기 위해 실행 중일 때만 prompt_id 지정
      const queue = await client.json<QueueResponse>('/queue');
      if (idsOf(queue.queue_running).has(promptId)) await client.post('/interrupt', { prompt_id: promptId });
    },

    preview: (promptId) => live.preview(promptId),

    async hasNode(classType, version) {
      const info = await client.json<Record<string, { description?: string }>>(
        `/object_info/${encodeURIComponent(classType)}`,
      );
      if (!Object.hasOwn(info, classType)) return false;
      return version === undefined || (info[classType]?.description ?? '').endsWith(`bitten/${version}`);
    },

    async forget(promptId) {
      // ADR-0034: 중간 노드 미리보기(ui 파일)를 먼저 지운다. 기록을 지우면 어떤 파일이었는지 잃는다.
      await client.post('/bitten/purge', { prompt_id: promptId }).catch(() => undefined);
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
        const graph = entry.prompt?.[2];
        const texts = nodeTexts(entry);
        return images.length > 0
          ? [
              {
                promptId,
                images,
                ...(isApiGraph(graph) ? { graph } : {}),
                ...(Object.keys(texts).length ? { texts } : {}),
              },
            ]
          : [];
      });
      const last = entries.at(-1)?.[0];
      return { items, cursor: last ?? sinceCursor };
    },
  };
}
