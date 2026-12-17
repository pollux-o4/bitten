// GAL-001: 사진 흐름 창 렌더링 — 그릴 줄 범위는 화면 근처만, 장 수와 무관.
import { describe, expect, it } from 'vitest';
import { EMPTY, stepRange } from './photo-flow';

describe('gal_001_time_slice', () => {
  type R = readonly [number, number];
  it.each<[string, R, R, R, number, { next: R; used: number }]>([
    ['보이는 칸(core)은 예산과 무관하게 곧바로', [0, 0], [0, 60], [12, 24], 0, { next: [12, 24], used: 12 }],
    ['여유분은 예산만큼만', [12, 24], [0, 60], [12, 24], 6, { next: [12, 30], used: 6 }],
    ['아래를 다 채우면 위로 늘린다', [10, 60], [0, 60], [20, 30], 4, { next: [6, 60], used: 4 }],
    ['목표 밖 칸은 곧바로 뺀다(예산을 쓰지 않는다)', [0, 60], [30, 90], [40, 50], 0, { next: [30, 60], used: 0 }],
    [
      '목표와 겹치지 않으면(멀리 뛰기) 보이는 칸에서 다시 시작한다',
      [0, 30],
      [500, 560],
      [520, 530],
      2,
      { next: [520, 532], used: 12 },
    ],
    ['목표가 비면 모두 뺀다', [0, 30], EMPTY, EMPTY, 10, { next: EMPTY, used: 0 }],
  ])('%s', (_, cur, goal, core, budget, want) => {
    expect(stepRange(cur, goal, core, budget)).toEqual(want);
  });
  it('여러 번 밟으면 목표에 닿는다', () => {
    let r: readonly [number, number] = [0, 0];
    for (let i = 0; i < 20; i++) r = stepRange(r, [0, 60], [24, 36], 6).next;
    expect(r).toEqual([0, 60]);
  });
});
