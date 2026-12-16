// known이 아닌 항목은 정렬 방향과 무관하게 항상 맨 뒤.
export interface Order<I> {
  compare: (a: I, b: I) => number;
  known?: (item: I) => boolean;
}
export interface Rules<I, F extends string, S extends string> {
  facets: Readonly<Record<F, (item: I) => readonly string[]>>;
  text: (item: I) => string;
  orders: Readonly<Record<S, Order<I>>>;
  tie: (a: I, b: I) => number;
}
export interface Question<F extends string, S extends string> {
  query: string;
  picks: Record<F, readonly string[]>;
  sort: S;
  reverse: boolean;
}
type Tally<F extends string> = Record<F, ReadonlyMap<string, number>>;
export interface Answer<I, F extends string> {
  hits: I[];
  // 자기 조건을 제외한 나머지 조건만 적용했을 때의 선택지별 개수.
  counts: Tally<F>;
}
export interface Finder<I, F extends string, S extends string> {
  totals: Tally<F>;
  ask(q: Question<F, S>): Answer<I, F>;
}

export function createFinder<I, F extends string, S extends string>(
  items: readonly I[],
  rules: Rules<I, F, S>,
): Finder<I, F, S> {
  const keys = Object.keys(rules.facets) as F[];
  const rows = items.map((item) => ({
    item,
    text: rules.text(item).toLowerCase(),
    cells: keys.map((key) => ({ key, values: rules.facets[key](item) })),
  }));
  const empty = () => Object.fromEntries(keys.map((k) => [k, new Map()])) as Record<F, Map<string, number>>;
  const add = (counts: Map<string, number>, values: readonly string[]) => {
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  };

  const totals = empty();
  for (const { cells } of rows) for (const { key, values } of cells) add(totals[key], values);

  type Cells = (typeof rows)[number]['cells'];
  const misses = (cells: Cells, want: Map<F, Set<string>>) =>
    cells.filter(({ key, values }) => {
      const set = want.get(key);
      return set && !values.some((v) => set.has(v));
    });

  // 어긋난 조건이 1개뿐이면 그 조건을 바꿨을 때 나올 항목이므로 해당 조건 개수에만 포함.
  const tally = (
    { item, text, cells }: (typeof rows)[number],
    words: string[],
    want: Map<F, Set<string>>,
    hits: I[],
    counts: Record<F, Map<string, number>>,
  ) => {
    if (!words.every((w) => text.includes(w))) return;
    const missed = misses(cells, want);
    if (missed.length > 1) return;
    if (!missed.length) hits.push(item);
    for (const { key, values } of missed.length ? missed : cells) add(counts[key], values);
  };

  const scan = (words: string[], want: Map<F, Set<string>>) => {
    const hits: I[] = [];
    const counts = empty();
    for (const row of rows) tally(row, words, want, hits, counts);
    return { hits, counts };
  };

  return {
    totals,
    ask({ query, picks, sort, reverse }) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const want = new Map(keys.filter((k) => picks[k].length).map((k) => [k, new Set(picks[k])]));
      const { hits, counts } = scan(words, want);
      const { compare, known = () => true } = rules.orders[sort];
      const sign = reverse ? -1 : 1;
      const order = (a: I, b: I) =>
        Number(known(b)) - Number(known(a)) || (known(a) ? sign * compare(a, b) : 0) || rules.tie(a, b);
      return { hits: hits.sort(order), counts };
    },
  };
}
