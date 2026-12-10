// GAL: 갤러리 여러 장 고르기·격자 밀도. 화면과 떨어진 순수 함수(테스트 대상).

/** 칸 하나의 고름 상태. 접힌 더미는 일부만 골라졌을 수 있다(mixed). */
export type Pick = 'on' | 'mixed' | 'off';

export function pickOf(set: ReadonlySet<string>, ids: readonly string[]): Pick {
  let n = 0;
  for (const id of ids) if (set.has(id)) n++;
  return n === 0 ? 'off' : n === ids.length ? 'on' : 'mixed';
}

/**
 * 끌어서 고르기(사진 앱): 시작 칸(anchor)부터 지금 칸(current)까지의 범위를 base에 더하거나 뺀다.
 * 시작 칸이 이미 골라져 있었으면 빼기, 아니면 더하기 — 끌던 방향을 되돌리면 base로 돌아간다. O(범위 안 사진 수).
 */
export function rangeSelect(
  order: readonly (readonly string[])[],
  anchor: number,
  current: number,
  base: ReadonlySet<string>,
  adding: boolean,
): Set<string> {
  const next = new Set(base);
  const [lo, hi] = anchor <= current ? [anchor, current] : [current, anchor];
  for (let i = Math.max(0, lo); i <= Math.min(order.length - 1, hi); i++)
    for (const id of order[i] ?? []) adding ? next.add(id) : next.delete(id);
  return next;
}

/** 칸 하나(낱장 또는 접힌 더미의 전부)를 켜고 끈다. 더미는 일부만 골라져 있어도 누르면 전부 고른다. */
export function toggleCell(set: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const next = new Set(set);
  const on = pickOf(set, ids) === 'on';
  for (const id of ids) on ? next.delete(id) : next.add(id);
  return next;
}

/** 지금 있는 사진만 남긴다(삭제·이동·거르기로 사라진 것). 바뀐 게 없으면 같은 집합을 돌려줘 다시 그리지 않는다. */
export function prune(set: ReadonlySet<string>, live: ReadonlySet<string>): ReadonlySet<string> {
  for (const id of set) if (!live.has(id)) return new Set([...set].filter((x) => live.has(x)));
  return set;
}

// 격자 밀도: 화면 폭이 정하는 기본 열 수 + 사용자가 고른 차이(dz). 열 수는 여기서만 계산한다(SSoT).
const GRID = { min: 2, max: 10, minCell: 56 } as const;
const baseColumns = (width: number) => (width >= 760 ? 6 : width >= 560 ? 4 : 3);
/** 칸이 손가락으로 누를 만한 크기(minCell) 아래로 작아지지 않는 최대 열 수. */
const maxColumns = (width: number, gap: number) =>
  Math.max(GRID.min, Math.min(GRID.max, Math.floor((width + gap) / (GRID.minCell + gap))));
export const columns = (width: number, gap: number, dz: number) =>
  Math.min(maxColumns(width, gap), Math.max(GRID.min, baseColumns(width) + Math.round(dz)));

/** 한 단계 바꾼 dz. 지금 보이는 열 수에서 출발하므로 경계에서 '변화 없는 단계'가 생기지 않는다. 경계면 그대로. */
export function stepDensity(width: number, gap: number, dz: number, step: -1 | 1): number {
  const now = columns(width, gap, dz);
  const next = columns(width, gap, now + step - baseColumns(width));
  return next === now ? dz : next - baseColumns(width);
}
/** 이 폭에서 더 크게(-1)·작게(+1) 갈 수 있는가(버튼 비활성화). */
export const canStep = (width: number, gap: number, dz: number, step: -1 | 1) =>
  stepDensity(width, gap, dz, step) !== dz;
