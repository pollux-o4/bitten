// ASSIST-001 · AI 도우미 상태: 설정(host가 정본) · 대화 한 줄기 · 스트림 수신. 화면은 이 모듈만 본다.
import {
  API,
  type AssistChatDto,
  AssistEvent,
  type AssistMessage,
  AssistProbeResultDto,
  AssistSettingsDto,
  type PatchAssistDto,
} from '@bitten/contracts';
import { t } from '@bitten/ui';
import * as v from 'valibot';
import { computed, reactive } from 'vue';
import { api } from './api';
import { activeBaseUrl } from './hosts';

export interface Turn extends AssistMessage {
  id: number;
  /** 서버가 보낸 생각(표시 전용, 다음 요청에 넣지 않는다). */
  thinking?: string;
  /** 끝나기 전 실패 문구. */
  error?: string;
}

/** SSE 조각을 이어 붙여 완성된 이벤트만 꺼낸다(순수). 남은 반쪽 줄은 rest로 돌려준다. */
export function parseSse(buffer: string): { events: AssistEvent[]; rest: string } {
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  const events: AssistEvent[] = [];
  for (const block of blocks) {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    if (!data) continue;
    try {
      const parsed = v.safeParse(AssistEvent, JSON.parse(data));
      if (parsed.success) events.push(parsed.output);
    } catch {
      // 깨진 줄은 버린다: 다음 줄이 이어서 온다
    }
  }
  return { events, rest };
}

/** 이벤트 하나를 마지막 답 칸에 반영한다(순수). 끝났으면 true. */
export function applyEvent(turn: Turn, event: AssistEvent): boolean {
  switch (event.type) {
    case 'delta':
      turn.content += event.text;
      return false;
    case 'thinking':
      turn.thinking = (turn.thinking ?? '') + event.text;
      return false;
    case 'done':
      return true;
    case 'error':
      turn.error = t(event.code === 'assist.unreachable' ? 'assist.error.unreachable' : 'assist.error.failed');
      return true;
  }
}

/** 보낼 대화: 실패했거나 빈 답은 빼고, 최근 것만(계약 상한 40). */
export function history(turns: readonly Turn[]): AssistMessage[] {
  return turns
    .filter((x) => !x.error && x.content.trim())
    .slice(-40)
    .map(({ role, content }) => ({ role, content }));
}

const state = reactive({
  settings: undefined as AssistSettingsDto | undefined,
  turns: [] as Turn[],
  streaming: false,
  open: false,
});
let seq = 0;
let controller: AbortController | undefined;

const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json' },
});

async function load() {
  try {
    state.settings = await api.call(AssistSettingsDto, API.assist);
  } catch {
    state.settings = undefined; // host가 아직 모르면 도우미는 숨는다
  }
}
async function patch(body: PatchAssistDto) {
  state.settings = await api.call(AssistSettingsDto, API.assist, json('PUT', body));
  if (!state.settings.enabled) state.open = false;
}
const probe = (url: string, key?: string) =>
  api.call(AssistProbeResultDto, API.assistProbe, json('POST', key ? { url, key } : { url }), 6000);

async function ask(text: string) {
  const content = text.trim();
  if (!content || state.streaming) return;
  state.turns.push({ id: ++seq, role: 'user', content });
  const body: AssistChatDto = { messages: history(state.turns) };
  state.turns.push({ id: ++seq, role: 'assistant', content: '' });
  // 반응형 프록시를 통해 고쳐야 화면이 따라온다
  const answer = state.turns[state.turns.length - 1] as Turn;
  state.streaming = true;
  controller = new AbortController();
  try {
    const res = await fetch(`${activeBaseUrl()}${API.assistChat}`, {
      ...json('POST', body),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const code = ((await res.json().catch(() => ({}))) as { code?: string }).code;
      answer.error = t(code === 'assist.disabled' ? 'assist.error.disabled' : 'assist.error.unreachable');
      if (code === 'assist.disabled') void load();
      return;
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const { events, rest } = parseSse(buffer + value);
      buffer = rest;
      if (events.some((e) => applyEvent(answer, e))) break;
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') answer.error = t('assist.error.unreachable');
  } finally {
    state.streaming = false;
    controller = undefined;
  }
}
function stop() {
  controller?.abort();
}
function reset() {
  stop();
  state.turns = [];
}
/** 실패한 답을 지우고 같은 질문을 다시 보낸다. */
function retry() {
  const i = state.turns.findLastIndex((x) => x.role === 'user');
  if (i < 0 || state.streaming) return;
  const [question] = state.turns.splice(i);
  if (question) void ask(question.content);
}

const enabled = computed(() => Boolean(state.settings?.enabled));

export function useAssist() {
  return { state, enabled, load, patch, probe, ask, stop, reset, retry };
}
