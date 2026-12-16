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

const DISK_OUTPUTS = new Set(['SaveImage', 'PreviewImage']);
const STREAMED = 'SaveImageWebsocket';

export const makesPicture = (graph: ApiGraph): boolean =>
  Object.values(graph).some((n) => DISK_OUTPUTS.has(n.class_type) || n.class_type === STREAMED);

// SHARE-008 1: 참여자 실행은 디스크에 쓰지 않고 웹소켓으로만 출력
export function withoutDiskOutputs(graph: ApiGraph): ApiGraph {
  return Object.fromEntries(
    Object.entries(graph).map(([id, node]) =>
      DISK_OUTPUTS.has(node.class_type)
        ? [id, { class_type: STREAMED, inputs: { images: node.inputs.images } }]
        : [id, node],
    ),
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
