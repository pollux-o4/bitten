export type Pick = 'on' | 'mixed' | 'off';

export function pickOf(set: ReadonlySet<string>, ids: readonly string[]): Pick {
  let n = 0;
  for (const id of ids) if (set.has(id)) n++;
  return n === 0 ? 'off' : n === ids.length ? 'on' : 'mixed';
}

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

export function toggleCell(set: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const next = new Set(set);
  const on = pickOf(set, ids) === 'on';
  for (const id of ids) on ? next.delete(id) : next.add(id);
  return next;
}

/** 바뀐 게 없으면 같은 집합을 돌려줘 재렌더를 막는다. */
export function prune(set: ReadonlySet<string>, live: ReadonlySet<string>): ReadonlySet<string> {
  for (const id of set) if (!live.has(id)) return new Set([...set].filter((x) => live.has(x)));
  return set;
}

const GRID = { min: 2, max: 10, minCell: 56 } as const;
const baseColumns = (width: number) => (width >= 760 ? 6 : width >= 560 ? 4 : 3);
const maxColumns = (width: number, gap: number) =>
  Math.max(GRID.min, Math.min(GRID.max, Math.floor((width + gap) / (GRID.minCell + gap))));
export const columns = (width: number, gap: number, dz: number) =>
  Math.min(maxColumns(width, gap), Math.max(GRID.min, baseColumns(width) + Math.round(dz)));

/** 현재 열 수에서 출발해 경계에서 변화 없는 단계가 생기지 않게 한다. */
export function stepDensity(width: number, gap: number, dz: number, step: -1 | 1): number {
  const now = columns(width, gap, dz);
  const next = columns(width, gap, now + step - baseColumns(width));
  return next === now ? dz : next - baseColumns(width);
}
export const canStep = (width: number, gap: number, dz: number, step: -1 | 1) =>
  stepDensity(width, gap, dz, step) !== dz;
