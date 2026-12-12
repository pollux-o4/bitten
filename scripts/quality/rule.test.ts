import { describe, expect, it } from 'vitest';
import { judge, type Rule } from './rule.ts';

const rule = (defaultCap?: number): Rule => ({
  name: 'r',
  spec: 'TEST-001',
  measure: () => ({}),
  ...(defaultCap === undefined ? {} : { defaultCap }),
});

describe('test_001 래칫 판정', () => {
  it('test_001_ratchet: 상한 초과·낮출 수 있는 상한은 실패, 같으면 통과', () => {
    expect(judge(rule(), { a: 2 }, { counts: { a: 2 } }).failures).toEqual([]);
    expect(judge(rule(), { a: 2 }, { counts: { a: 3 } }).failures).toHaveLength(1);
    expect(judge(rule(), { a: 2 }, { counts: { a: 1 } }).failures[0]).toContain('낮출 수 있다');
    expect(judge(rule(), {}, { counts: { a: 1 } }).failures).toHaveLength(1); // 새 위반은 기본 상한 0
  });

  it('test_001_ratchet_update: 기본 상한 이하는 기록하지 않고, 초과분은 기존 상한으로 자름', () => {
    expect(judge(rule(300), {}, { counts: { f: 280 } }).lowered).toEqual({});
    expect(judge(rule(300), { f: 320 }, { counts: { f: 310 } }).lowered).toEqual({ f: 310 });
    expect(judge(rule(300), { f: 320 }, { counts: { f: 330 } }).lowered).toEqual({ f: 320 });
  });
});
