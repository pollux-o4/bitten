import { describe, expect, it } from 'vitest';
import { complexityCounts } from './structure.ts';

const at = (path: string, score: number) => ({
  message: `Excessive complexity of ${score} detected (max: 15).`,
  location: { path },
});

describe('complexity', () => {
  it('파일별 초과 점수를 합해 줄 이동에 흔들리지 않는다', () => {
    expect(complexityCounts([at('a.ts', 20), at('a.ts', 16), at('b.ts', 30)])).toEqual({ 'a.ts': 6, 'b.ts': 15 });
  });
});
