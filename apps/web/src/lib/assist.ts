// ASSIST-001·002
import {
  ASSIST_CHAT,
  ASSIST_IMAGE,
  type AssistBriefDto,
  type AssistEvent,
  type AssistImage,
  type AssistMessage,
  type AssistSettingsDto,
} from '@bitten/contracts';
import { type ChatTurn, t } from '@bitten/ui';
import { computed, reactive } from 'vue';
import { tError } from './errors';
import { usePersisted } from './persisted';
import { memberApi } from './share-api';

export function applyEvent(turn: ChatTurn, event: AssistEvent): boolean {
  if (event.type === 'delta') turn.content += event.text;
  else if (event.type === 'thinking') turn.thinking = (turn.thinking ?? '') + event.text;
  else if (event.type === 'error') turn.error = tError(event);
  return event.type === 'done' || event.type === 'error';
}

export interface Shot {
  src: string;
  ref: AssistImage;
}
export interface Turn extends Omit<ChatTurn, 'images'> {
  attached?: readonly Shot[];
}
export const toView = (turn: Turn): ChatTurn =>
  turn.attached?.length ? { ...turn, images: turn.attached.map((s) => s.src) } : turn;

const room = (tray: readonly Shot[]) => Math.max(0, ASSIST_IMAGE.max - tray.length);
const keyOf = (s: Shot) => (s.ref.kind === 'asset' ? `asset:${s.ref.id}` : s.src);

/** skipped = 넘쳐서 미읽음, failed = 읽기 실패. 넘침이 읽기 실패보다 우선. */
export function admit(
  tray: readonly Shot[],
  incoming: readonly Shot[],
  { skipped = 0, failed = 0 } = {},
): { add: Shot[]; notice: 'assist.image.limit' | 'assist.error.image' | undefined } {
  const seen = new Set(tray.map(keyOf));
  const fresh = incoming.filter((s) => !seen.has(keyOf(s)) && seen.add(keyOf(s)));
  const add = fresh.slice(0, room(tray));
  const over = skipped > 0 || add.length < fresh.length;
  const notice = over ? 'assist.image.limit' : failed ? 'assist.error.image' : undefined;
  return { add, notice };
}

/** 실패·빈 답과 생각은 빼고 최근 말만, 사진은 뒤에서부터 예산 배분. */
export function history(turns: readonly Turn[]): AssistMessage[] {
  const kept = turns.filter((x) => !x.error && (x.content.trim() || x.attached?.length)).slice(-ASSIST_CHAT.messages);
  let budget: number = ASSIST_IMAGE.max;
  const out: AssistMessage[] = new Array(kept.length);
  for (let i = kept.length - 1; i >= 0; i--) {
    const { role, content, attached = [] } = kept[i] as Turn;
    const images = budget > 0 ? attached.slice(-budget).map((s) => s.ref) : [];
    budget -= images.length;
    out[i] = { role, content, ...(images.length ? { images } : {}) };
  }
  return out;
}

/** 올리는 양만 줄이고 최종 규칙은 host가 다시 맞춘다. */
async function shrink(file: File): Promise<Shot> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, ASSIST_IMAGE.edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((ok, no) =>
    canvas.toBlob((b) => (b ? ok(b) : no(new Error('encode failed'))), 'image/jpeg', 0.85),
  );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { src: URL.createObjectURL(blob), ref: { kind: 'data', type: 'image/jpeg', bytes } };
}
const release = (shots: readonly Shot[]) => {
  for (const s of shots) if (s.ref.kind === 'data') URL.revokeObjectURL(s.src);
};

export interface AssistPort {
  brief(): Promise<AssistBriefDto>;
  chat: typeof memberApi.assistChat;
}
const memberPort: AssistPort = { brief: memberApi.assist, chat: memberApi.assistChat };
let port: AssistPort | undefined;
/** ADR-0022: 참여자 묶음이 방장 api에 닿지 않게 방장 앱이 꽂는다. */
export const setAssistPort = (p: AssistPort) => {
  port = p;
};

const state = reactive({
  settings: undefined as AssistSettingsDto | undefined,
  brief: undefined as AssistBriefDto | undefined,
  turns: [] as Turn[],
  streaming: false,
  open: false,
  pending: [] as Shot[],
  notice: '',
});
function put(incoming: readonly Shot[], counts?: { skipped?: number; failed?: number }) {
  const { add, notice } = admit(state.pending, incoming, counts);
  state.pending.push(...add);
  state.notice = notice ? t(notice) : '';
}
async function attachFiles(files: readonly File[]) {
  const take = files.slice(0, room(state.pending)); // 넘치는 파일은 줄이지도 않는다
  const shots = (await Promise.all(take.map((f) => shrink(f).catch(() => undefined)))).filter((s) => s !== undefined);
  put(shots, { skipped: files.length - take.length, failed: take.length - shots.length });
}
function detach(index: number) {
  release(state.pending.splice(index, 1));
  state.notice = '';
}
let seq = 0;
let controller: AbortController | undefined;

async function load() {
  state.brief = await port?.brief().catch(() => undefined); // host가 모르면 도우미는 숨는다
}

async function ask(text: string) {
  const content = text.trim();
  if ((!content && !state.pending.length) || state.streaming) return;
  const shots = state.pending.splice(0);
  state.notice = '';
  state.turns.push({ id: ++seq, role: 'user', content, ...(shots.length ? { attached: shots } : {}) });
  const messages = history(state.turns);
  state.turns.push({ id: ++seq, role: 'assistant', content: '' });
  const answer = state.turns[state.turns.length - 1] as Turn; // 반응형 프록시로 고쳐야 화면이 따라온다
  state.streaming = true;
  controller = new AbortController();
  try {
    if (!port) return;
    for await (const event of port.chat({ messages }, controller.signal)) if (applyEvent(answer, event)) break;
  } catch (err) {
    if ((err as Error).name !== 'AbortError') answer.error = (err as Error).message;
    if (!controller?.signal.aborted) void load();
  } finally {
    state.streaming = false;
    controller = undefined;
  }
}
const stop = () => controller?.abort();
function reset() {
  stop();
  release([...state.pending, ...state.turns.flatMap((x) => x.attached ?? [])]);
  state.turns = [];
  state.pending = [];
  state.notice = '';
}
function retry() {
  const i = state.turns.findLastIndex((x) => x.role === 'user');
  const [question] = i < 0 || state.streaming ? [] : (state.turns.splice(i) as Turn[]);
  if (!question) return;
  state.pending = [...(question.attached ?? [])];
  void ask(question.content);
}

const shared = computed(() => Boolean(state.brief?.enabled));
/** SHARE-001 13 */
const hiddenOnThisDevice = usePersisted('bitten.grub.hidden', '');
const hidden = computed({
  get: () => hiddenOnThisDevice.value === '1',
  set: (v: boolean) => {
    hiddenOnThisDevice.value = v ? '1' : '';
    if (v) state.open = false;
  },
});
const enabled = computed(() => shared.value && !hidden.value);
const canAttach = computed(() => room(state.pending) > 0);

/** 참여자 앱: 갤러리 id는 방장 것이라 기기 사진만 쓴다. */
export function useMemberAssist() {
  setAssistPort(memberPort);
  return useAssist();
}

export function useAssist() {
  return {
    state,
    enabled,
    shared,
    hidden,
    canAttach,
    load,
    put,
    ask,
    stop,
    reset,
    retry,
    attachFiles,
    detach,
  };
}
