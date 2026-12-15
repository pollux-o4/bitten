// ASSIST-001·002 · AI 도우미 상태: 설정(host가 정본) · 대화 한 줄기 · 보낼 사진. 전송은 api, 그리기는 ui(BChatPanel)가 맡는다.
import {
  ASSIST_CHAT,
  ASSIST_IMAGE,
  type AssistBriefDto,
  type AssistEvent,
  type AssistImage,
  type AssistMessage,
  type AssistSettingsDto,
  type CreateAssistLinkDto,
  type PatchAssistDto,
  type PatchAssistLinkDto,
} from '@bitten/contracts';
import { type ChatTurn, t } from '@bitten/ui';
import { computed, reactive } from 'vue';
import { api } from './api';
import { tError } from './errors';

/** 이벤트 하나를 답 칸에 반영한다(순수). 오류 문구는 공통 오류 표에서. 끝났으면 true. */
export function applyEvent(turn: ChatTurn, event: AssistEvent): boolean {
  if (event.type === 'delta') turn.content += event.text;
  else if (event.type === 'thinking') turn.thinking = (turn.thinking ?? '') + event.text;
  else if (event.type === 'error') turn.error = tError(event);
  return event.type === 'done' || event.type === 'error';
}

/** 붙인 사진 한 장: 미리보기 주소 + 보낼 참조(갤러리 id 또는 줄인 바이트). 기기 사진은 src(blob:)가 곧 신원. */
export interface Shot {
  src: string;
  ref: AssistImage;
}
/** 화면 칸. 사진은 attached 하나가 정본이고, 화면의 images는 여기서 만든다(toView). */
export interface Turn extends Omit<ChatTurn, 'images'> {
  attached?: readonly Shot[];
}
export const toView = (turn: Turn): ChatTurn =>
  turn.attached?.length ? { ...turn, images: turn.attached.map((s) => s.src) } : turn;

const room = (tray: readonly Shot[]) => Math.max(0, ASSIST_IMAGE.max - tray.length);
const keyOf = (s: Shot) => (s.ref.kind === 'asset' ? `asset:${s.ref.id}` : s.src);

/**
 * 붙이기 규칙 한 곳(순수): 이미 붙은 것은 거르고 남은 칸만큼 받는다.
 * skipped = 읽지도 않고 버린 수(넘침), failed = 읽기에 실패한 수. 넘침이 읽기 실패보다 먼저 알려진다.
 */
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

/** 보낼 대화: 실패·빈 답과 생각은 빼고 최근 말만. 사진은 뒤에서부터 합계 예산을 나눠 준다(한 번 훑기 O(n)). */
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

/** 기기 사진 → 긴 변 1024 JPEG 바이트 + 미리보기 blob: 주소. 올리는 양만 줄이고, 최종 규칙은 host가 다시 맞춘다. */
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
/** blob: 미리보기는 대화가 지워질 때 함께 돌려준다. */
const release = (shots: readonly Shot[]) => {
  for (const s of shots) if (s.ref.kind === 'data') URL.revokeObjectURL(s.src);
};

/**
 * 도우미가 붙는 길(Strategy): 방장은 설정 전체를 읽고, 참여자는 켜짐·모델 이름만. 대화 규칙·화면은 같다.
 * 앱마다 한 번 고른다(참여자 앱은 시작할 때 useMemberAssist).
 */
interface AssistPort {
  brief(): Promise<AssistBriefDto>;
  chat: typeof api.assistChat;
}
const briefOf = (s: AssistSettingsDto): AssistBriefDto => {
  const model = s.links.find((l) => l.id === s.activeId)?.model;
  return { enabled: s.enabled, ...(model ? { model } : {}) };
};
const ownerPort: AssistPort = {
  async brief() {
    state.settings = await api.assist();
    return briefOf(state.settings);
  },
  chat: api.assistChat,
};
const memberPort: AssistPort = { brief: api.memberAssist, chat: api.memberAssistChat };
let port = ownerPort;

const state = reactive({
  settings: undefined as AssistSettingsDto | undefined,
  brief: undefined as AssistBriefDto | undefined,
  turns: [] as Turn[],
  streaming: false,
  open: false,
  /** 다음 말에 붙일 사진. */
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
/** 갤러리 사진은 id만 보낸다(원본 줄이기는 host). */
const attachAsset = (id: string) => put([{ src: api.fileUrl(id, 'thumb'), ref: { kind: 'asset', id } }]);
function detach(index: number) {
  release(state.pending.splice(index, 1));
  state.notice = '';
}
let seq = 0;
let controller: AbortController | undefined;

async function load() {
  state.brief = await port.brief().catch(() => undefined); // host가 모르면 도우미는 숨는다
}
async function patch(body: PatchAssistDto) {
  state.settings = await api.patchAssist(body);
  state.brief = briefOf(state.settings);
  if (!state.settings.enabled) state.open = false;
}
/** ASSIST-003 · 연결 CRUD(Template Method): 바꾼 뒤 설정 전체를 다시 읽는다 — 쓰는 연결·켜짐이 같이 바뀔 수 있다. */
async function mutate<T>(call: () => Promise<T>): Promise<T> {
  const out = await call();
  await load();
  if (!state.settings?.enabled) state.open = false;
  return out;
}
const links = {
  create: (body: CreateAssistLinkDto) => mutate(() => api.createAssistLink(body)),
  update: (id: string, body: PatchAssistLinkDto) => mutate(() => api.patchAssistLink(id, body)),
  remove: (id: string) => mutate(() => api.removeAssistLink(id)),
};
/** 쓰는 연결(채팅 머리의 모델 이름 등). */
const activeLink = computed(() => state.settings?.links.find((l) => l.id === state.settings?.activeId));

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
    for await (const event of port.chat({ messages }, controller.signal)) if (applyEvent(answer, event)) break;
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
  release([...state.pending, ...state.turns.flatMap((x) => x.attached ?? [])]);
  state.turns = [];
  state.pending = [];
  state.notice = '';
}
/** 실패한 답을 지우고 같은 질문을 다시 보낸다. */
function retry() {
  const i = state.turns.findLastIndex((x) => x.role === 'user');
  const [question] = i < 0 || state.streaming ? [] : (state.turns.splice(i) as Turn[]);
  if (!question) return;
  state.pending = [...(question.attached ?? [])];
  void ask(question.content);
}

const enabled = computed(() => Boolean(state.brief?.enabled));
const canAttach = computed(() => room(state.pending) > 0);

/** 참여자 앱: 도우미를 참여자 길로 붙인다. 사진은 기기 것만(갤러리 id는 방장 것이라 쓰지 않는다). */
export function useMemberAssist() {
  port = memberPort;
  return useAssist();
}

export function useAssist() {
  return {
    state,
    enabled,
    canAttach,
    load,
    patch,
    links,
    activeLink,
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
