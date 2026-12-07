import { describe, expect, it } from 'vitest';
import { num, pair, rec, str } from './json-shape.ts';

describe('json-shape', () => {
  it('wf_003_num은 유한한 숫자만 반환한다', () => {
    expect(num(0)).toBe(0);
    expect(num(-12.5)).toBe(-12.5);
    expect(num(Number.NaN)).toBeUndefined();
    expect(num(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(num('1')).toBeUndefined();
    expect(num(null)).toBeUndefined();
  });

  it('wf_003_str은 비어 있지 않은 문자열만 반환한다', () => {
    expect(str('abc')).toBe('abc');
    expect(str('')).toBeUndefined();
    expect(str(123)).toBeUndefined();
    expect(str(undefined)).toBeUndefined();
  });

  it('wf_003_rec은 배열이 아닌 객체만 반환한다', () => {
    expect(rec({ a: 1 })).toEqual({ a: 1 });
    expect(rec(null)).toBeUndefined();
    expect(rec([])).toBeUndefined();
    expect(rec('obj')).toBeUndefined();
  });

  it('wf_003_pair는 [x, y] 배열과 {0: x, 1: y} 객체를 모두 읽는다', () => {
    expect(pair([10, 20])).toEqual([10, 20]);
    expect(pair({ 0: 30, 1: 40 })).toEqual([30, 40]);
    expect(pair([10])).toBeUndefined();
    expect(pair([10, Number.NaN])).toBeUndefined();
    expect(pair(null)).toBeUndefined();
  });
});
