// SHARE-001: 함께 쓰기 1차. 참여자는 제공자가 공개한 워크플로의 바꿀 값(exposed)만 보낸다.
import type { ApiGraph } from './graph.ts';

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

/** SHARE-007 6: 방장은 나갈 수 없다(함께 쓰기를 끈다). */
export const canLeave = (actor: { readonly host: boolean }): boolean => !actor.host;
