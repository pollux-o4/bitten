import { describe, expect, it } from 'vitest';
import { cycle } from './cycle';

describe('cycle', () => {
  const opts = ['1:1', '4:5', '16:9'] as const;
  it('앞뒤로 순환한다', () => {
    expect(cycle(opts, '16:9', 1)).toBe('1:1');
    expect(cycle(opts, '1:1', -1)).toBe('16:9');
    expect(cycle(opts, '4:5', -7)).toBe('1:1');
  });
  it('목록에 없는 값은 처음 기준, 빈 목록은 undefined', () => {
    expect(cycle(opts, '2:3' as never, 1)).toBe('4:5');
    expect(cycle([], 'x', 1)).toBeUndefined();
  });
});
