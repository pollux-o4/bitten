/** 목록에서 ids를 뺀다. Set 조회라 O(목록 + ids). 낙관적 반영(휴지통·복구·영구 삭제)이 같이 쓴다. */
export function without<T extends { id: string }>(list: readonly T[], ids: readonly string[]): T[] {
  const gone = new Set(ids);
  return list.filter((x) => !gone.has(x.id));
}
