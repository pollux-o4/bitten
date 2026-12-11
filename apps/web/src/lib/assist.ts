// ASSIST-001 · AI 도우미 상태: 설정(host가 정본) · 대화 한 줄기. 전송은 api, 그리기는 ui(BChatPanel)가 맡는다.
import type { AssistEvent, AssistMessage, AssistSettingsDto, PatchAssistDto } from '@bitten/contracts';
import { type ChatTurn, t } from '@bitten/ui';
import { computed, reactive } from 'vue';
import { api } from './api';

/** 이벤트 하나를 답 칸에 반영한다(순수). 끝났으면 true. */
export function applyEvent(turn: ChatTurn, event: AssistEvent): boolean {
  if (event.type === 'delta') turn.content += event.text;
  else if (event.type === 'thinking') turn.thinking = (turn.thinking ?? '') + event.text;
  else if (event.type === 'error')
    turn.error = t(event.code === 'assist.unreachable' ? 'assist.error.unreachable' : 'assist.error.failed');
  return event.type === 'done' || event.type === 'error';
}

/** 보낼 대화: 실패·빈 답과 생각은 빼고, 최근 40개(계약 상한). */
export function history(turns: readonly ChatTurn[]): AssistMessage[] {
  return turns
    .filter((x) => !x.error && x.content.trim())
    .slice(-40)
    .map(({ role, content }) => ({ role, content }));
}

const state = reactive({
  settings: undefined as AssistSettingsDto | undefined,
  turns: [] as ChatTurn[],
  streaming: false,
  open: false,
});
let seq = 0;
let controller: AbortController | undefined;

async function load() {
  state.settings = await api.assist().catch(() => undefined); // host가 모르면 도우미는 숨는다
}
async function patch(body: PatchAssistDto) {
  state.settings = await api.patchAssist(body);
  if (!state.settings.enabled) state.open = false;
}

async function ask(text: string) {
  const content = text.trim();
  if (!content || state.streaming) return;
  state.turns.push({ id: ++seq, role: 'user', content });
  const messages = history(state.turns);
  state.turns.push({ id: ++seq, role: 'assistant', content: '' });
  const answer = state.turns[state.turns.length - 1] as ChatTurn; // 반응형 프록시로 고쳐야 화면이 따라온다
  state.streaming = true;
  controller = new AbortController();
  try {
    for await (const event of api.assistChat({ messages }, controller.signal)) if (applyEvent(answer, event)) break;
  } catch (err) {
    if ((err as Error).name !== 'AbortError') answer.error = (err as Error).message;
    if (!controller?.signal.aborted) void load(); // 꺼졌을 수 있다
  } finally {
    state.streaming = false;
    controller = undefined;
  }
}
const stop = () => controller?.abort();
function reset() {
  stop();
  state.turns = [];
}
/** 실패한 답을 지우고 같은 질문을 다시 보낸다. */
function retry() {
  const i = state.turns.findLastIndex((x) => x.role === 'user');
  const [question] = i < 0 || state.streaming ? [] : state.turns.splice(i);
  if (question) void ask(question.content);
}

const enabled = computed(() => Boolean(state.settings?.enabled));

export function useAssist() {
  return { state, enabled, load, patch, probe: api.probeAssist, ask, stop, reset, retry };
}
