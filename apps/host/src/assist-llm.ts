// ASSIST-001 · LLM 포트와 OpenAI 호환 어댑터(Adapter). 서버 종류는 이 파일 밖으로 새지 않는다.

import { type AssistEvent, createSseDecoder } from '@bitten/contracts';

export interface LlmConnection {
  url: string;
  key?: string | undefined;
  model?: string | undefined;
}

/** LLM에 보낼 말 한 개. images는 이미 정규화된 data URL(ASSIST-002). */
export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: readonly string[] | undefined;
}

/** 도우미가 LLM에게 바라는 두 가지: 모델 목록(연결 확인)과 대화 스트림. */
export interface LlmPort {
  /** 실패하면 던진다. */
  models(): Promise<string[]>;
  /** 끝은 늘 done 또는 error 하나. 신호가 끊기면 조용히 멈춘다. */
  chat(messages: readonly LlmMessage[], signal: AbortSignal): AsyncIterable<AssistEvent>;
}
/** 연결 확인 실패 원인. 화면이 고칠 곳(주소·키)을 가리키게 나눈다. */
export type LlmProbeFailure = 'unreachable' | 'keyRejected' | 'notCompatible';
export class LlmProbeError extends Error {
  readonly failure: LlmProbeFailure;
  constructor(failure: LlmProbeFailure) {
    super(`llm probe: ${failure}`);
    this.failure = failure;
  }
}
const isKeyRejected = (status: number) => status === 401 || status === 403;
/** 대화 요청이 본문을 읽기 전에 끝나는 원인. */
const refusalOf = (res: Response | undefined) =>
  !res ? ('assist.unreachable' as const) : isKeyRejected(res.status) ? ('assist.keyRejected' as const) : undefined;

export type LlmFactory = (conn: LlmConnection) => LlmPort;

const PROBE_TIMEOUT_MS = 5_000;
const SYSTEM_PROMPT =
  '당신은 ComfyUI 조작 앱 bitten의 AI 도우미입니다. 이미지 생성 프롬프트 작성·다듬기와 사용 중 문제 해결을 돕고 간결하게 답하세요.';

interface Delta {
  content?: unknown;
  reasoning_content?: unknown;
  reasoning?: unknown;
}
interface Chunk {
  choices?: { delta?: Delta; message?: Delta }[];
}

/** OpenAI 조각 하나 → 도우미 이벤트(생각 먼저, 답 다음). */
function* eventsOf(chunk: Chunk): Generator<AssistEvent> {
  const d = chunk.choices?.[0]?.delta ?? chunk.choices?.[0]?.message;
  const thinking = d?.reasoning_content ?? d?.reasoning;
  if (typeof thinking === 'string' && thinking) yield { type: 'thinking', text: thinking };
  if (typeof d?.content === 'string' && d.content) yield { type: 'delta', text: d.content };
}

/** 사진이 있으면 OpenAI 부분 배열(글 먼저, 사진은 순서대로), 없으면 기존 문자열. */
const toOpenAi = ({ role, content, images }: LlmMessage) => ({
  role,
  content: images?.length
    ? [{ type: 'text', text: content }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))]
    : content,
});

/** 응답 본문 → OpenAI 조각들. 스트림(SSE)과 스트림을 무시한 JSON 둘 다 받는다(Strategy). */
async function* chunksOf(res: Response): AsyncGenerator<Chunk> {
  if ((res.headers.get('content-type') ?? '').includes('application/json')) {
    yield (await res.json()) as Chunk;
    return;
  }
  if (!res.body) throw new Error('empty body');
  const decoder = createSseDecoder();
  const parse = function* (payloads: string[]) {
    for (const p of payloads) {
      if (p === '[DONE]') return;
      try {
        yield JSON.parse(p) as Chunk;
      } catch {
        // 비표준 조각은 건너뛴다
      }
    }
  };
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) yield* parse(decoder.push(r.value));
  yield* parse(decoder.end());
}

/** 받은 응답을 답 조각으로 흘린다. 끝은 done, 끊기면 failed(신호로 멈춘 것은 조용히). */
async function* streamOf(res: Response, signal: AbortSignal): AsyncIterable<AssistEvent> {
  try {
    if (!res.ok) throw new Error(`status ${res.status}`);
    for await (const chunk of chunksOf(res)) yield* eventsOf(chunk);
    yield { type: 'done' };
  } catch {
    if (!signal.aborted) yield { type: 'error', code: 'assist.failed' };
  }
}

export function openAiCompatible(conn: LlmConnection, fetchFn: typeof fetch): LlmPort {
  const headers = { 'content-type': 'application/json', ...(conn.key ? { authorization: `Bearer ${conn.key}` } : {}) };
  // 연결 실패면 undefined(응답 상태 검사는 호출 쪽).
  const post = (messages: Parameters<LlmPort['chat']>[0], signal: AbortSignal) =>
    fetchFn(`${conn.url}/v1/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        ...(conn.model ? { model: conn.model } : {}),
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages.map(toOpenAi)],
        stream: true,
        temperature: 0.7,
      }),
    }).catch(() => undefined);
  return {
    async models() {
      const res = await fetchFn(`${conn.url}/v1/models`, {
        headers,
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      }).catch(() => {
        throw new LlmProbeError('unreachable');
      });
      if (isKeyRejected(res.status)) throw new LlmProbeError('keyRejected');
      const data = res.ok
        ? ((await res.json().catch(() => undefined)) as { data?: unknown } | undefined)?.data
        : undefined;
      if (!Array.isArray(data)) throw new LlmProbeError('notCompatible');
      return data.flatMap((m) => (typeof (m as { id?: unknown })?.id === 'string' ? [(m as { id: string }).id] : []));
    },
    async *chat(messages, signal) {
      const res = await post(messages, signal);
      const refused = refusalOf(res);
      if (refused || !res) {
        if (!signal.aborted) yield { type: 'error', code: refused ?? 'assist.unreachable' };
        return;
      }
      yield* streamOf(res, signal);
    },
  };
}
