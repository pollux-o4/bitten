import { describe, expect, it } from 'vitest';
import { galleryGroups, STACK_GAP_MS, stacks } from './gallery';

const a = (id: string, prompt: string, createdAt: number, model = 'flux') => ({ id, prompt, model, createdAt });
const T = new Date(2026, 11, 10, 12).getTime();

describe('GAL 묶음', () => {
  it('gal_stack_이웃한_같은_프롬프트를_묶는다', () => {
    const s = stacks([a('1', '등대', T), a('2', '등대', T - 1000), a('3', '숲', T - 2000)]);
    expect(s.map((x) => x.items.map((i) => i.id))).toEqual([['1', '2'], ['3']]);
  });
  it('gal_stack_번갈아_나온_결과도_프롬프트별로_묶는다', () => {
    const s = stacks([a('1', '등대', T), a('2', '숲', T - 1), a('3', '등대', T - 2)]);
    expect(s.map((x) => x.items.map((i) => i.id))).toEqual([['1', '3'], ['2']]);
  });
  it('gal_stack_모델만_바꾼_비교도_묶고_간격이_멀면_끊는다', () => {
    expect(stacks([a('1', '등대', T), a('2', '등대', T, 'sdxl')])).toHaveLength(1);
    expect(stacks([a('1', '등대', T), a('2', '등대', T - STACK_GAP_MS - 1)])).toHaveLength(2);
  });
  it('gal_stack_빈_프롬프트는_묶지_않고_순서가_어긋나도_묶지_않는다', () => {
    expect(stacks([a('1', ' ', T), a('2', '', T - 1)])).toHaveLength(2);
    expect(stacks([a('1', '등대', T - 1000), a('2', '등대', T)])).toHaveLength(2);
  });
  it('gal_stack_앞_장이_빠져도_key가_같다', () => {
    const all = stacks([a('1', '등대', T), a('2', '등대', T - 1)]);
    const rest = stacks([a('2', '등대', T - 1)]);
    expect(rest[0]?.key).toBe(all[0]?.key);
  });
  it('gal_stack_날짜를_넘지_않는다', () => {
    const g = galleryGroups(
      [a('1', '등대', T - 12 * 3600_000 + 60_000), a('2', '등대', T - 12 * 3600_000 - 60_000)],
      T,
    );
    expect(g.map((x) => x.stacks.length)).toEqual([1, 1]);
  });
  it('gal_stack_여러_날의_같은_프롬프트도_key가_겹치지_않는다', () => {
    const g = galleryGroups([a('1', '등대', T), a('2', '등대', T - 86400_000)], T);
    const keys = g.flatMap((x) => x.stacks.map((s) => s.key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
