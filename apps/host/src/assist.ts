// ASSIST-001 · AI 도우미: OpenAI 호환 LLM 서버 설정 저장·연결 확인·SSE 채팅 중계.

import type {
  AssistChatDto,
  AssistEvent,
  AssistProbeDto,
  AssistProbeResultDto,
  AssistSettingsDto,
  PatchAssistDto,
} from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { RouteResult } from './http/route.ts';
import type { AssistRecord, Store } from './store.ts';

const CONFIG_ID = 'default';
const PROBE_TIMEOUT_MS = 5_000;
const SYSTEM_PROMPT =
  '당신은 ComfyUI 조작 앱 bitten의 AI 도우미입니다. 이미지 생성 프롬프트 작성·다듬기와 사용 중 문제 해결을 돕고 간결하게 답하세요.';

const normalizeUrl = (url: string): string => url.trim().replace(/\/+$/, '');

function toDto(rec: AssistRecord | undefined): AssistSettingsDto {
  if (!rec) return { enabled: false, hasKey: false };
  return {
    enabled: rec.enabled,
    ...(rec.url ? { url: rec.url } : {}),
    ...(rec.model ? { model: rec.model } : {}),
    hasKey: Boolean(rec.key),
  };
}

/** GET /api/assist: 키 값은 절대 노출하지 않고 hasKey만 돌려준다. */
export function getAssistSettings(store: Store): AssistSettingsDto {
  return toDto(store.assist.get(CONFIG_ID));
}

async function probeUrl(url: string, key: string | undefined, fetchFn: typeof fetch): Promise<AssistProbeResultDto> {
  const base = normalizeUrl(url);
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {};
  let res: Response;
  try {
    res = await fetchFn(`${base}/v1/models`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(409, 'assist server unreachable', 'assist.unreachable');
  }
  if (!res.ok) {
    throw new HttpError(409, 'assist server unreachable', 'assist.unreachable');
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new HttpError(409, 'assist server unreachable', 'assist.unreachable');
  }
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) {
    throw new HttpError(409, 'assist server unreachable', 'assist.unreachable');
  }
  const models = data
    .map((item) => (typeof (item as { id?: unknown } | null)?.id === 'string' ? (item as { id: string }).id : null))
    .filter((id): id is string => id !== null);
  return { models };
}

/** POST /api/assist/probe: 저장 전 주소 확인. key가 없으면 저장된 키를 쓴다. */
export function probeAssist(dto: AssistProbeDto, store: Store, fetchFn: typeof fetch): Promise<AssistProbeResultDto> {
  const key = dto.key !== undefined ? dto.key || undefined : store.assist.get(CONFIG_ID)?.key;
  return probeUrl(dto.url, key, fetchFn);
}

/** PUT /api/assist: 부분 갱신. enabled=true면 저장 전 연결 확인 필수. url=null이면 enabled=false. */
export async function updateAssistSettings(
  patch: PatchAssistDto,
  store: Store,
  fetchFn: typeof fetch,
  now: () => number,
): Promise<AssistSettingsDto> {
  const prev = store.assist.get(CONFIG_ID);
  const url = patch.url === null ? undefined : patch.url !== undefined ? normalizeUrl(patch.url) : prev?.url;
  const key = patch.key === null ? undefined : patch.key !== undefined ? patch.key || undefined : prev?.key;
  const model =
    patch.model === null ? undefined : patch.model !== undefined ? patch.model.trim() || undefined : prev?.model;
  const enabled = patch.url === null ? false : patch.enabled !== undefined ? patch.enabled : (prev?.enabled ?? false);

  if (enabled) {
    if (!url) throw new HttpError(409, 'assist server unreachable', 'assist.unreachable');
    await probeUrl(url, key, fetchFn);
  }

  const next: AssistRecord = {
    id: CONFIG_ID,
    createdAt: prev?.createdAt ?? now(),
    enabled,
    ...(url ? { url } : {}),
    ...(key ? { key } : {}),
    ...(model ? { model } : {}),
  };
  store.assist.save(next);
  return toDto(next);
}

interface ChatDelta {
  content?: unknown;
  reasoning_content?: unknown;
  reasoning?: unknown;
}

interface ChatChunk {
  choices?: Array<{ delta?: ChatDelta; message?: ChatDelta }>;
}

function emitDelta(delta: ChatDelta | undefined, emit: (ev: AssistEvent) => void): void {
  if (!delta) return;
  const thinking = delta.reasoning_content ?? delta.reasoning;
  if (typeof thinking === 'string' && thinking.length > 0) {
    emit({ type: 'thinking', text: thinking });
  }
  if (typeof delta.content === 'string' && delta.content.length > 0) {
    emit({ type: 'delta', text: delta.content });
  }
}

async function readSseBody(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  emit: (ev: AssistEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        try {
          const parsed = JSON.parse(payload) as ChatChunk;
          emitDelta(parsed.choices?.[0]?.delta, emit);
        } catch {
          // 일부 서버의 비표준 주석·조각은 건너뛴다.
        }
      }
    }
    const tail = (buffer + decoder.decode()).trim();
    if (!signal.aborted && tail.startsWith('data:')) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          const parsed = JSON.parse(payload) as ChatChunk;
          emitDelta(parsed.choices?.[0]?.delta, emit);
        } catch {
          // 무시
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** POST /api/assist/chat: 꺼져 있으면 409, 켜져 있으면 SSE 스트리밍 응답을 준비한다. */
export function prepareAssistChat(dto: AssistChatDto, store: Store, fetchFn: typeof fetch): RouteResult {
  const rec = store.assist.get(CONFIG_ID);
  if (!rec?.enabled || !rec.url) {
    throw new HttpError(409, 'assist is disabled', 'assist.disabled');
  }
  const { url, key, model } = rec;

  return {
    sse: async (send, signal) => {
      const emit = (ev: AssistEvent) => send(ev);
      let res: Response;
      try {
        res = await fetchFn(`${url}/v1/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(key ? { authorization: `Bearer ${key}` } : {}),
          },
          body: JSON.stringify({
            ...(model ? { model } : {}),
            messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...dto.messages],
            stream: true,
            temperature: 0.7,
          }),
          signal,
        });
      } catch {
        if (!signal.aborted) emit({ type: 'error', code: 'assist.unreachable' });
        return;
      }

      if (!res.ok) {
        if (!signal.aborted) emit({ type: 'error', code: 'assist.failed' });
        return;
      }

      try {
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          const body = (await res.json()) as ChatChunk;
          if (!signal.aborted) {
            emitDelta(body.choices?.[0]?.message ?? body.choices?.[0]?.delta, emit);
            emit({ type: 'done' });
          }
          return;
        }
        if (!res.body) {
          if (!signal.aborted) emit({ type: 'error', code: 'assist.failed' });
          return;
        }
        await readSseBody(res.body, signal, emit);
        if (!signal.aborted) emit({ type: 'done' });
      } catch {
        if (!signal.aborted) emit({ type: 'error', code: 'assist.failed' });
      }
    },
  };
}
