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
