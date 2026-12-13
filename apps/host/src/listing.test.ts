import { expect, it } from 'vitest';
import { HttpError } from './errors.ts';
import { listQuery, pageOf } from './listing.ts';

const even = { even: (n: number) => n % 2 === 0 };
const q = (s: string) => listQuery(new URLSearchParams(s), ['even'] as const);

it('share_006_list_page: 거르기 → 순서 → 쪽, 질의가 없으면 전체, 모르는 값은 400', () => {
  const newestFirst = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
  expect(pageOf(newestFirst, q(''), even)).toEqual(newestFirst);
  expect(pageOf(newestFirst, q('only=even&order=old&offset=1&limit=2'), even)).toEqual([2, 4]);
  for (const bad of ['order=x', 'only=odd', 'limit=0', 'limit=201', 'offset=-1'])
    expect(() => q(bad), bad).toThrow(HttpError);
});
