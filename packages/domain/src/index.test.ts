import { describe, expect, it } from 'vitest';
import { progressOf } from './index.ts';

describe('progressOf', () => {
  it('단계/전체 비율을 0~1로 자른다', () => {
    expect(progressOf(14, 28)).toBe(0.5);
    expect(progressOf(40, 28)).toBe(1);
    expect(progressOf(3, 0)).toBe(0);
  });
});
