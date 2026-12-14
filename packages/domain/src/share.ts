// SHARE-001: 함께 쓰기 1차. 참여자는 제공자가 공개한 워크플로의 바꿀 값(exposed)만 보낸다.
import { type ApiGraph, isLink } from './graph.ts';
import { MODEL_FILE } from './option-role.ts';
import type { WorkflowOption } from './workflow.ts';

/** 참여자가 바꿔도 되는 역할: 글과 시드. 모델·이미지(파일)·크기·샘플링은 방장 PC 자원·파일을 건드리므로 뺀다. */
const MEMBER_SAFE_ROLES: ReadonlySet<string> = new Set(['prompt', 'negative', 'seed']);

/**
 * 참여자가 바꿀 칸. 방장이 고른 칸(exposed)이 있으면 그것, 없으면 방장 옵션 전체에서 안전한 것만.
 * 방장 옵션 시트와 같은 목록(SSoT)에서 거르므로 순서·모양이 같다. O(옵션 수).
 */
export function memberEditable<T extends Pick<WorkflowOption, 'key' | 'role' | 'kind'>>(
  options: readonly T[],
  exposed: readonly string[],
): T[] {
  const chosen = new Set(exposed);
  return options.filter((o) => chosen.has(o.key) && MEMBER_SAFE_ROLES.has(o.role) && o.kind !== 'image');
}

/** 사람이 쓴 글이 들어 있는 값: 빈 글·모델 파일 이름이 아닌 문자열이 하나라도 있으면(배열·객체는 안까지). */
function authored(v: unknown): boolean {
  if (typeof v === 'string') return v.trim() !== '' && !MODEL_FILE.test(v);
  if (Array.isArray(v)) return v.some(authored);
  return typeof v === 'object' && v !== null && Object.values(v).some(authored);
}

/**
 * SHARE-001 6: 공개한 프롬프트를 가로막는 고정 글. 그 노드의 상류(로더에서 멈춤)에서 공개하지 않은 글 칸 키.
 * 목록 값(combos)은 사람이 쓴 글이 아니라 뺀다. 노드마다 한 번 방문 — O(노드 + 연결).
 */
export function promptShadows(
  graph: ApiGraph,
  prompts: readonly string[],
  { exposed = prompts, combos = {} }: { exposed?: readonly string[]; combos?: Readonly<Record<string, unknown>> } = {},
): string[] {
  const open = new Set(exposed);
  const seen = new Set<string>();
  const out: string[] = [];
  const stack = prompts.map((k) => k.slice(0, k.indexOf('.')));
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = graph[id];
    if (seen.has(id) || !node || /loader/i.test(node.class_type)) continue;
    seen.add(id);
    for (const [input, value] of Object.entries(node.inputs)) {
      const key = `${id}.${input}`;
      if (isLink(value)) stack.push(value[0]);
      else if (!open.has(key) && !(key in combos) && authored(value)) out.push(key);
    }
  }
  return out.sort();
}

export interface Published {
  readonly exposed: readonly string[];
  readonly values: Readonly<Record<string, unknown>>;
}
export type MemberValues = { ok: Record<string, unknown> } | { rejected: string[] };

/** 참여자 값 + 제공자 고정값. 공개하지 않은 키가 섞이면 실행하지 않고 그 키들을 돌려준다. */
export function memberValues(pub: Published, sent: Readonly<Record<string, unknown>>): MemberValues {
  const open = new Set(pub.exposed); // O(공개+보낸 키), 키마다 목록을 다시 훑지 않는다
  const rejected = Object.keys(sent).filter((k) => !open.has(k));
  return rejected.length ? { rejected } : { ok: { ...pub.values, ...sent } };
}

/** SHARE-008 1: 디스크에 쓰는 출력 노드. */
const DISK_OUTPUTS = new Set(['SaveImage', 'PreviewImage']);

/** SHARE-008 1: 참여자 실행 사본의 출력 노드를 웹소켓으로만 내보내는 공식 노드로 바꾼다. 입력 연결은 그대로. O(노드 수). */
export function withoutDiskOutputs(graph: ApiGraph): ApiGraph {
  return Object.fromEntries(
    Object.entries(graph).map(([id, node]) =>
      DISK_OUTPUTS.has(node.class_type)
        ? [id, { class_type: 'SaveImageWebsocket', inputs: { images: node.inputs.images } }]
        : [id, node],
    ),
  );
}

// SHARE-006: 공용 갤러리. 올리기는 본인 동의가 있어야 하고, 프롬프트·값은 고른 때만 함께 간다.
export interface Outcome {
  readonly image: Uint8Array;
  readonly settings: Readonly<Record<string, unknown>>;
}
export interface PublishChoice {
  readonly agreed: boolean;
  readonly withSettings: boolean;
}
export type SharedCopy = { ok: { image: Uint8Array; settings?: Record<string, unknown> } } | { rejected: 'consent' };

/** 기기가 푼 결과에서 방에 올릴 사본을 만든다. 동의 없으면 올리지 않는다. */
export function sharedCopy(outcome: Outcome, choice: PublishChoice): SharedCopy {
  if (!choice.agreed) return { rejected: 'consent' };
  return {
    ok: choice.withSettings ? { image: outcome.image, settings: { ...outcome.settings } } : { image: outcome.image },
  };
}

/** SHARE-006 7·8: 올린 사람과 방장만 내린다. */
export const canUnpublish = (actor: { readonly id: string; readonly host: boolean }, ownerId: string): boolean =>
  actor.host || actor.id === ownerId;

// SHARE-007: 나가기·내보내기 때 지울 것. 기본은 모두 지움.
export interface LeaveChoice {
  readonly keepOutcomes: boolean;
  readonly keepShared: boolean;
}
export interface LeaveCleanup {
  readonly sessions: true;
  readonly queued: true;
  readonly outcomes: boolean;
  readonly account: boolean;
  readonly shared: 'remove' | 'anonymize';
}

/** 세션·대기 작업은 늘 끊고, 봉인본·계정은 남겨 두기를 고른 때만 둔다. 공용 사본은 남기기를 고르면 익명으로. */
export const leaveCleanup = (c: LeaveChoice): LeaveCleanup => ({
  sessions: true,
  queued: true,
  outcomes: !c.keepOutcomes,
  account: !c.keepOutcomes,
  shared: c.keepShared ? 'anonymize' : 'remove',
});

// 방 수명(SHARE-001 9·SHARE-007): 참여자 상태와 허용 전이 표의 정본. host는 이 표로만 상태를 바꾼다.
export type MemberStatus = 'active' | 'paused' | 'gone';
export type MemberEvent = 'pause' | 'resume' | 'kick' | 'leave';
type Role = 'host' | 'self';
const LIVE: readonly MemberStatus[] = ['active', 'paused'];
/** 전이마다 출발 상태·도착 상태·할 수 있는 사람. 나간(gone) 참여자는 어떤 전이도 없다. */
const ROOM_TABLE: Readonly<Record<MemberEvent, { from: readonly MemberStatus[]; to: MemberStatus; by: Role }>> = {
  pause: { from: LIVE, to: 'paused', by: 'host' },
  resume: { from: LIVE, to: 'active', by: 'host' },
  kick: { from: LIVE, to: 'gone', by: 'host' },
  leave: { from: LIVE, to: 'gone', by: 'self' },
};
export type RoomTransition = { ok: MemberStatus } | { rejected: 'state' | 'actor' };

/** O(1) 표 조회. 행위자가 다르면 'actor', 출발 상태가 아니면 'state'. */
export function roomTransition(
  from: MemberStatus,
  event: MemberEvent,
  actor: { readonly host: boolean },
): RoomTransition {
  const t = ROOM_TABLE[event];
  if (t.by !== (actor.host ? 'host' : 'self')) return { rejected: 'actor' };
  return t.from.includes(from) ? { ok: t.to } : { rejected: 'state' };
}

/** SHARE-007 6: 방장은 나갈 수 없다(함께 쓰기를 끈다). */
export const canLeave = (actor: { readonly host: boolean }): boolean =>
  ROOM_TABLE.leave.by === (actor.host ? 'host' : 'self');

/** SHARE-007 5: 내보내기는 고를 수 없다. 봉인본은 두고(SHARE-001 9) 공용 사본은 내린다. */
export const KICK_CLEANUP: LeaveCleanup = leaveCleanup({ keepOutcomes: true, keepShared: false });

/** CUS-001: 홈에 처음 올릴 때 고를 칸. 프롬프트 중 기본 글이 가장 긴 것 하나(주 프롬프트). */
export function mainPromptKeys(options: readonly Pick<WorkflowOption, 'key' | 'role' | 'value'>[]): string[] {
  let best: { key: string; len: number } | undefined;
  for (const o of options) {
    if (o.role !== 'prompt') continue;
    const len = typeof o.value === 'string' ? o.value.length : 0;
    if (!best || len > best.len) best = { key: o.key, len };
  }
  return best ? [best.key] : [];
}
