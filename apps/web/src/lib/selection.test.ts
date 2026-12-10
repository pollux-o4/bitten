import { describe, expect, it } from 'vitest';
import { canStep, columns, pickOf, prune, rangeSelect, stepDensity, toggleCell } from './selection';

const order = [['a'], ['b1', 'b2'], ['c'], ['d']];

describe('GAL 고르기', () => {
  it('gal_select_끌어서_범위를_더한다', () => {
    expect([...rangeSelect(order, 0, 2, new Set(), true)]).toEqual(['a', 'b1', 'b2', 'c']);
  });
  it('gal_select_거꾸로_끌어도_같은_범위', () => {
    expect([...rangeSelect(order, 3, 2, new Set(['a']), true)].sort()).toEqual(['a', 'c', 'd']);
  });
  it('gal_select_시작칸이_골라져_있으면_뺀다', () => {
    expect([...rangeSelect(order, 1, 2, new Set(['a', 'b1', 'b2', 'c']), false)]).toEqual(['a']);
  });
  it('gal_select_범위_밖_인덱스는_무시', () => {
    expect(rangeSelect(order, -3, 99, new Set(), true).size).toBe(5);
  });
  it('gal_select_더미는_일부만_골라지면_mixed_누르면_전부', () => {
    expect(pickOf(new Set(['b1']), ['b1', 'b2'])).toBe('mixed');
    expect([...toggleCell(new Set(['b1']), ['b1', 'b2'])].sort()).toEqual(['b1', 'b2']);
    expect(toggleCell(new Set(['b1', 'b2']), ['b1', 'b2']).size).toBe(0);
  });
  it('gal_select_사라진_사진은_빼고_그대로면_같은_집합', () => {
    const s = new Set(['a', 'b']);
    expect(prune(s, new Set(['a', 'b', 'c']))).toBe(s);
    expect([...prune(s, new Set(['a']))]).toEqual(['a']);
  });
});

describe('GAL 밀도', () => {
  it('gal_density_폭별_기본_열과_최소_칸_크기', () => {
    expect(columns(375, 4, 0)).toBe(3);
    expect(columns(1000, 4, 0)).toBe(6);
    expect(columns(375, 4, 9)).toBe(6); // (375+4)/(56+4) = 6.3 → 6열이 한계
    expect(columns(375, 4, -9)).toBe(2);
  });
  it('gal_density_경계에서_변화_없는_단계가_없다', () => {
    let dz = 0;
    dz = stepDensity(375, 4, dz, -1); // 3 → 2열
    expect(columns(375, 4, dz)).toBe(2);
    expect(canStep(375, 4, dz, -1)).toBe(false);
    dz = stepDensity(375, 4, dz, 1); // 한 번에 3열로 돌아온다
    expect(columns(375, 4, dz)).toBe(3);
  });
});
