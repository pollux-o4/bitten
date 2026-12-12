// SHARE-001: 함께 쓰기 1차. 참여자는 제공자가 공개한 워크플로의 바꿀 값(exposed)만 보낸다.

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
