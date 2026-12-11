// ASSIST-001·002 · AI 도우미 상태: 설정(host가 정본) · 대화 한 줄기 · 보낼 사진. 전송은 api, 그리기는 ui(BChatPanel)가 맡는다.
import {
  ASSIST_IMAGE,
  type AssistEvent,
  type AssistImage,
  type AssistMessage,
  type AssistSettingsDto,
  type PatchAssistDto,
} from '@bitten/contracts';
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

/** 화면 칸 + 다시 보낼 사진 참조(갤러리 id 또는 줄인 data URL). */
export interface Turn extends ChatTurn {
  attached?: readonly AssistImage[];
}

/**
 * 보낼 대화: 실패·빈 답과 생각은 빼고 최근 40개. 사진은 뒤에서부터 합계 4장 예산을 나눠 준다(계약 상한, 한 번 훑기 O(n)).
 */
export function history(turns: readonly Turn[]): AssistMessage[] {
  const kept = turns.filter((x) => !x.error && (x.content.trim() || x.attached?.length)).slice(-40);
  let budget: number = ASSIST_IMAGE.max;
  const out: AssistMessage[] = new Array(kept.length);
  for (let i = kept.length - 1; i >= 0; i--) {
    const { role, content, attached = [] } = kept[i] as Turn;
    const images = budget > 0 ? attached.slice(-budget) : [];
    budget -= images.length;
    out[i] = { role, content, ...(images.length ? { images } : {}) };
  }
  return out;
}

/** 기기 사진 → 긴 변 1024 JPEG data URL. 올리는 양만 줄이고, 최종 규칙은 host가 다시 맞춘다. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, ASSIST_IMAGE.edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

const state = reactive({
  settings: undefined as AssistSettingsDto | undefined,
  turns: [] as Turn[],
  streaming: false,
  open: false,
  /** 다음 말에 붙일 사진. src = 미리보기. */
  pending: [] as { src: string; ref: AssistImage }[],
  notice: '',
});
const room = () => ASSIST_IMAGE.max - state.pending.length;
async function attachFiles(files: readonly File[]) {
  const take = files.slice(0, room());
  const urls = await Promise.all(take.map((f) => shrink(f).catch(() => undefined)));
  const items = urls.flatMap((url) => (url ? [{ src: url, ref: { kind: 'data', url } as const }] : []));
  state.notice = '';
  state.pending.push(...items.slice(0, room()));
  if (files.length > take.length) state.notice = t('assist.image.limit');
  else if (items.length < take.length) state.notice = t('assist.error.image');
}
/** 갤러리 사진은 id만 보낸다(원본 줄이기는 host). 이미 붙였으면 그대로. */
function attachAsset(id: string) {
  if (state.pending.some((p) => p.ref.kind === 'asset' && p.ref.id === id)) return;
  if (!room()) {
    state.notice = t('assist.image.limit');
    return;
  }
  state.pending.push({ src: api.fileUrl(id, 'thumb'), ref: { kind: 'asset', id } });
  state.notice = '';
}
function detach(index: number) {
  state.pending.splice(index, 1);
  state.notice = '';
}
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
  if ((!content && !state.pending.length) || state.streaming) return;
  const shots = state.pending.splice(0);
  state.notice = '';
  state.turns.push({
    id: ++seq,
    role: 'user',
    content,
    ...(shots.length ? { images: shots.map((s) => s.src), attached: shots.map((s) => s.ref) } : {}),
  });
  const messages = history(state.turns);
  state.turns.push({ id: ++seq, role: 'assistant', content: '' });
  const answer = state.turns[state.turns.length - 1] as Turn; // 반응형 프록시로 고쳐야 화면이 따라온다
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
  state.pending = [];
  state.notice = '';
}
/** 실패한 답을 지우고 같은 질문을 다시 보낸다. */
function retry() {
  const i = state.turns.findLastIndex((x) => x.role === 'user');
  const [question] = i < 0 || state.streaming ? [] : (state.turns.splice(i) as Turn[]);
  if (!question) return;
  state.pending = (question.attached ?? []).map((ref, k) => ({ src: question.images?.[k] ?? '', ref }));
  void ask(question.content);
}

const enabled = computed(() => Boolean(state.settings?.enabled));

export function useAssist() {
  return {
    state,
    enabled,
    load,
    patch,
    probe: api.probeAssist,
    ask,
    stop,
    reset,
    retry,
    attachFiles,
    attachAsset,
    detach,
  };
}
