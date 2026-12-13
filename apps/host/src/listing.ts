// 목록 조회 한 골격(GAL 내 갤러리 · SHARE-006 공용 갤러리): 최신 순 원본 → 거르기(Strategy 표) → 순서 → 쪽.
import { HttpError } from './errors.ts';

export type ListOrder = 'new' | 'old';
export interface ListQuery<F extends string> {
  readonly offset: number;
  /** 없으면 끝까지(기존 전체 목록 호출과 같다). */
  readonly limit?: number;
  readonly order: ListOrder;
  readonly only?: F;
}
/** 자원마다 `only=<이름>`으로 고를 거르기 전략. */
export type ListFilters<T, F extends string> = Readonly<Record<F, (item: T) => boolean>>;

export const LIST_LIMIT_MAX = 200;
const bad = (what: string) => new HttpError(400, `invalid list query: ${what}`, 'request.invalid');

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
  return {
    offset: int('offset', 0) ?? 0,
    order,
    ...(limit === undefined ? {} : { limit }),
    ...(only === undefined ? {} : { only: only as F }),
  };
}

/** 최신 순 목록에서 한 쪽. 한 번 훑고 쪽이 차면 멈춘다: 시간 O(offset+limit 까지의 원소), 공간 O(쪽). */
export function pageOf<T, F extends string>(
  newestFirst: readonly T[],
  q: ListQuery<F>,
  filters: ListFilters<T, F>,
): T[] {
  const keep = q.only === undefined ? undefined : filters[q.only];
  const end = q.limit === undefined ? Number.POSITIVE_INFINITY : q.offset + q.limit;
  const out: T[] = [];
  let seen = 0;
  const n = newestFirst.length;
  for (let k = 0; k < n && seen < end; k++) {
    const item = newestFirst[q.order === 'new' ? k : n - 1 - k] as T;
    if (keep && !keep(item)) continue;
    if (seen++ >= q.offset) out.push(item);
  }
  return out;
}
