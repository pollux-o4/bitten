import type { ApiGraph } from './graph.ts';
import type { WorkflowOption } from './workflow.ts';

// SHARE-001 7: 참여자는 파일 업로드 불가
export function memberEditable<T extends Pick<WorkflowOption, 'key' | 'kind'>>(
  options: readonly T[],
  keys: readonly string[],
): T[] {
  const open = new Set(keys);
  return options.filter((o) => open.has(o.key) && o.kind !== 'image');
}

export interface Published {
  readonly exposed: readonly string[];
  readonly values: Readonly<Record<string, unknown>>;
}
export type MemberValues = { ok: Record<string, unknown> } | { rejected: string[] };

export function memberValues(pub: Published, sent: Readonly<Record<string, unknown>>): MemberValues {
  const open = new Set(pub.exposed);
  const rejected = Object.keys(sent).filter((k) => !open.has(k));
  return rejected.length ? { rejected } : { ok: { ...pub.values, ...sent } };
}

// ADR-0034: 참여자 실행의 결과 출력 → 디스크 없이 보내는 노드. 표에 없는 디스크 출력은 친구 실행 불가.
export const BITTEN_STREAM = 'BittenStreamOutput';
export const BITTEN_NODE_VERSION = '2';
/** 스트림 출력 노드 하나: 이름 · 이어받는 입력 · 엔진에 있어야 할 판(없으면 판 무관). */
export interface StreamNode {
  readonly node: string;
  readonly input: string;
  readonly version?: string;
}
const IMAGE: StreamNode = { node: 'SaveImageWebsocket', input: 'images' };
const AUDIO: StreamNode = { node: BITTEN_STREAM, input: 'audio', version: BITTEN_NODE_VERSION };
const STREAM_FOR: Readonly<Record<string, StreamNode>> = {
  SaveImage: IMAGE,
  PreviewImage: IMAGE,
  SaveImageWebsocket: IMAGE,
  SaveAudio: AUDIO,
  SaveAudioMP3: AUDIO,
  SaveAudioOpus: AUDIO,
  PreviewAudio: AUDIO,
  [BITTEN_STREAM]: AUDIO,
};
const UNSUPPORTED = new Set([
  'SaveVideo',
  'SaveWEBM',
  'SaveAnimatedWEBP',
  'SaveAnimatedPNG',
  'SaveGLB',
  'SaveLatent',
  'VHS_VideoCombine',
]);

export type MemberOutputs = { ok: readonly StreamNode[] } | { blocked: 'noResult' | 'unsupported' };

/** 필요한 스트림 노드 목록, 아니면 막는 이유. 방장 목록·친구 목록·실행이 모두 이것만 쓴다. */
export function memberOutputs(graph: ApiGraph): MemberOutputs {
  const types = Object.values(graph).map((n) => n.class_type);
  if (types.some((t) => UNSUPPORTED.has(t))) return { blocked: 'unsupported' };
  const needs = [...new Set(types.flatMap((t) => STREAM_FOR[t] ?? []))];
  return needs.length ? { ok: needs } : { blocked: 'noResult' };
}

// SHARE-008 1: 참여자 실행은 디스크에 쓰지 않고 웹소켓으로만 출력
export function withoutDiskOutputs(graph: ApiGraph): ApiGraph {
  return Object.fromEntries(
    Object.entries(graph).map(([id, node]) => {
      const to = STREAM_FOR[node.class_type];
      return to ? [id, { class_type: to.node, inputs: { [to.input]: node.inputs[to.input] } }] : [id, node];
    }),
  );
}

export interface Outcome {
  readonly image: Uint8Array;
  readonly settings: Readonly<Record<string, unknown>>;
}
export interface PublishChoice {
  readonly agreed: boolean;
  readonly withSettings: boolean;
}
export type SharedCopy = { ok: { image: Uint8Array; settings?: Record<string, unknown> } } | { rejected: 'consent' };

export function sharedCopy(outcome: Outcome, choice: PublishChoice): SharedCopy {
  if (!choice.agreed) return { rejected: 'consent' };
  return {
    ok: choice.withSettings ? { image: outcome.image, settings: { ...outcome.settings } } : { image: outcome.image },
  };
}

export const canUnpublish = (actor: { readonly id: string; readonly host: boolean }, ownerId: string): boolean =>
  actor.host || actor.id === ownerId;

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

export const leaveCleanup = (c: LeaveChoice): LeaveCleanup => ({
  sessions: true,
  queued: true,
  outcomes: !c.keepOutcomes,
  account: !c.keepOutcomes,
  shared: c.keepShared ? 'anonymize' : 'remove',
});

export type MemberStatus = 'active' | 'paused' | 'gone';
export type MemberEvent = 'pause' | 'resume' | 'kick' | 'leave';
type Role = 'host' | 'self';
const LIVE: readonly MemberStatus[] = ['active', 'paused'];
const ROOM_TABLE: Readonly<Record<MemberEvent, { from: readonly MemberStatus[]; to: MemberStatus; by: Role }>> = {
  pause: { from: LIVE, to: 'paused', by: 'host' },
  resume: { from: LIVE, to: 'active', by: 'host' },
  kick: { from: LIVE, to: 'gone', by: 'host' },
  leave: { from: LIVE, to: 'gone', by: 'self' },
};
export type RoomTransition = { ok: MemberStatus } | { rejected: 'state' | 'actor' };

export function roomTransition(
  from: MemberStatus,
  event: MemberEvent,
  actor: { readonly host: boolean },
): RoomTransition {
  const t = ROOM_TABLE[event];
  if (t.by !== (actor.host ? 'host' : 'self')) return { rejected: 'actor' };
  return t.from.includes(from) ? { ok: t.to } : { rejected: 'state' };
}

export const canLeave = (actor: { readonly host: boolean }): boolean =>
  ROOM_TABLE.leave.by === (actor.host ? 'host' : 'self');

export const KICK_CLEANUP: LeaveCleanup = leaveCleanup({ keepOutcomes: true, keepShared: false });

export function mainPromptKeys(options: readonly Pick<WorkflowOption, 'key' | 'role' | 'value'>[]): string[] {
  let best: { key: string; rank: number } | undefined;
  for (const o of options) {
    if (o.role !== 'prompt') continue;
    const len = typeof o.value === 'string' ? o.value.length : 0;
    const rank = (o.key.includes('#') ? 0 : 1e9) + len;
    if (!best || rank > best.rank) best = { key: o.key, rank };
  }
  return best ? [best.key] : [];
}
