/**
 * 여러 조건으로 찾기(도메인을 모르는 순수 엔진). 조건 안에서는 OR, 조건끼리는 AND.
 * 무엇이 조건이고 어떻게 줄 세우는지는 Rules 표가 정한다: 새 조건·정렬은 표에 한 줄(OCP).
 */
/** 정렬 기준 하나. compare는 바른 방향이고, known이 아닌 항목은 어느 방향이든 맨 뒤다. */
export interface Order<I> {
  compare: (a: I, b: I) => number;
  known?: (item: I) => boolean;
}
export interface Rules<I, F extends string, S extends string> {
  /** 조건마다 항목이 가진 값. */
  facets: Readonly<Record<F, (item: I) => readonly string[]>>;
  /** 검색어를 찾을 글. */
  text: (item: I) => string;
  /** 정렬 방법(Strategy). 값이 같으면 tie. */
  orders: Readonly<Record<S, Order<I>>>;
  tie: (a: I, b: I) => number;
}
export interface Question<F extends string, S extends string> {
  query: string;
  picks: Record<F, readonly string[]>;
  sort: S;
  /** 기준은 그대로 두고 방향만 뒤집는다. */
  reverse: boolean;
}
type Tally<F extends string> = Record<F, ReadonlyMap<string, number>>;
export interface Answer<I, F extends string> {
  hits: I[];
  /** 그 값을 골랐을 때 나올 개수(자기 조건은 빼고 나머지를 모두 적용). */
  counts: Tally<F>;
}
export interface Finder<I, F extends string, S extends string> {
  /** 걸러지지 않은 전체 개수. */
  totals: Tally<F>;
  ask(q: Question<F, S>): Answer<I, F>;
}

/** 값은 항목마다 한 번만 뽑아 둔다(공간 O(n · 조건 수)). 물음 하나는 한 번 훑는다: 시간 O(n · 조건 수) + 정렬 O(k log k). */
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

  // 행 하나: 검색어에 맞고 어긋난 조건이 없으면 결과.
  // 하나뿐이면 그 조건의 값을 바꿨을 때 나올 항목이니 그 조건의 개수에만 든다.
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

  // 단계: 검색어·조건으로 결과와 조건별 개수를 한 번에 센다. 시간 O(행 × 칸)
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
