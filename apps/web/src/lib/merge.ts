/** 새로 받은 항목 중 목록에 없는 것만 앞에 붙인다. 이미 있는 항목은 목록 쪽(더 최신)을 유지한다. */
export function mergeById<T extends { id: string }>(incoming: readonly T[], current: readonly T[]): T[] {
  const known = new Set(current.map((x) => x.id));
  return [...incoming.filter((x) => !known.has(x.id)), ...current];
}
