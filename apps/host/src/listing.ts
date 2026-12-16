// GAL · SHARE-006
import { HttpError } from './errors.ts';

type ListOrder = 'new' | 'old';
export interface ListQuery<F extends string> {
  readonly offset: number;
  /** 없으면 끝까지(기존 전체 목록 호출과 같다). */
  readonly limit?: number;
  readonly order: ListOrder;
  readonly only?: F;
  /** 커서: 마지막으로 받은 항목 열쇠. 찾으면 그 다음부터(새 글이 앞에 붙어도 겹침 없음), 지워져 못 찾으면 offset. */
  readonly after?: string;
}
export type ListFilters<T, F extends string> = Readonly<Record<F, (item: T) => boolean>>;

const LIST_LIMIT_MAX = 200;
const LIST_CURSOR_MAX = 128;
const bad = (what: string) => new HttpError(400, `invalid list query: ${what}`, 'request.invalid');

/** 열쇠 하나(커서·올린 사람). 비었거나 너무 길면 400. */
export function listKey(params: URLSearchParams, key: string): string | undefined {
  const v = params.get(key) ?? undefined;
  if (v !== undefined && (!v || v.length > LIST_CURSOR_MAX)) throw bad(key);
  return v;
}

/** 쿼리 문자열 → 질의. 모르는 값은 400(조용히 다른 목록을 주지 않는다). */
export function listQuery<F extends string>(params: URLSearchParams, filters: readonly F[]): ListQuery<F> {
  const int = (key: string, min: number, max = Number.MAX_SAFE_INTEGER) => {
    const raw = params.get(key);
    if (raw === null) return undefined;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) throw bad(key);
    return n;
  };
  const order = params.get('order') ?? 'new';
  if (order !== 'new' && order !== 'old') throw bad('order');
  const only = params.get('only') ?? undefined;
  if (only !== undefined && !filters.includes(only as F)) throw bad('only');
  const limit = int('limit', 1, LIST_LIMIT_MAX);
  const after = listKey(params, 'after');
  return {
    offset: int('offset', 0) ?? 0,
    order,
    ...(limit === undefined ? {} : { limit }),
    ...(only === undefined ? {} : { only: only as F }),
    ...(after === undefined ? {} : { after }),
  };
}

/** 순서·거르기를 적용해 하나씩 내준다(멈추면 더 훑지 않는다). */
function* ordered<T>(newestFirst: readonly T[], order: ListOrder, keep: ((item: T) => boolean) | undefined) {
  const n = newestFirst.length;
  for (let k = 0; k < n; k++) {
    const item = newestFirst[order === 'new' ? k : n - 1 - k] as T;
    if (!keep || keep(item)) yield item;
  }
}
function take<T>(items: Iterator<T>, skip: number, limit = Number.POSITIVE_INFINITY): T[] {
  const out: T[] = [];
  for (let seen = 0, next = items.next(); !next.done && out.length < limit; next = items.next())
    if (seen++ >= skip) out.push(next.value);
  return out;
}

/**
 * 최신 순 목록에서 한 쪽. 쪽이 차면 멈춘다: 시간 O(커서·offset+limit 까지의 원소), 공간 O(쪽).
 * 커서(after)는 keyOf가 있을 때만 쓴다. 커서를 못 찾으면(그새 지워짐) offset으로 한 번 더 훑는다.
 */
export function pageOf<T, F extends string>(
  newestFirst: readonly T[],
  q: ListQuery<F>,
  filters: ListFilters<T, F>,
  { keyOf, where }: { keyOf?: (item: T) => string; where?: (item: T) => boolean } = {},
): T[] {
  const only = q.only === undefined ? undefined : filters[q.only];
  const keep = only && where ? (item: T) => only(item) && where(item) : (only ?? where);
  if (keyOf && q.after !== undefined) {
    const items = ordered(newestFirst, q.order, keep);
    for (let next = items.next(); !next.done; next = items.next())
      if (keyOf(next.value) === q.after) return take(items, 0, q.limit);
  }
  return take(ordered(newestFirst, q.order, keep), q.offset, q.limit);
}
