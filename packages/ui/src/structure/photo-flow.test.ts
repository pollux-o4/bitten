// GAL-001: 사진 흐름 창 렌더링 — 그릴 줄 범위는 화면 근처만, 장 수와 무관.
import { describe, expect, it } from 'vitest';
import { cellSize, EMPTY, rowSpan, rowWindow, stepRange } from './photo-flow';

describe('gal_001_window', () => {
  const H = 800;
  const P = 100;
  it('화면 위아래 한 화면까지의 줄만 고른다', () => {
    // 칸 영역이 화면 맨 위에 있으면 [−800, 1600) 구간 → 0..16줄
    expect(rowWindow(0, 1000, P, H)).toEqual([0, 16]);
    // 3000px 내려간 자리: (3000−800)/100 = 22 ~ (3000+1600)/100 = 46
    expect(rowWindow(-3000, 1000, P, H)).toEqual([22, 46]);
  });
  it('그릴 줄 수는 전체 줄 수와 무관하다(O(화면))', () => {
    const [a, b] = rowWindow(-50_000, 100_000, P, H);
    expect(b - a).toBeLessThanOrEqual(Math.ceil((H * 3) / P) + 1);
  });
  it('화면에서 먼 묶음·잴 수 없는 값은 빈 범위', () => {
    expect(rowWindow(5000, 10, P, H)).toBe(EMPTY);
    expect(rowWindow(-5000, 10, P, H)).toBe(EMPTY);
    expect(rowWindow(0, 10, 0, H)).toBe(EMPTY);
    expect(rowWindow(0, 0, P, H)).toBe(EMPTY);
    // 끝 줄을 넘지 않는다
    expect(rowWindow(-100, 3, P, H)).toEqual([0, 3]);
  });
  it('칸 폭·한 줄 칸 수는 CSS 식과 같다', () => {
    expect(cellSize(1000, 4, 4)).toBe(247);
    expect(rowSpan(2, 6)).toBe(2);
    expect(rowSpan(9, 6)).toBe(6);
    expect(rowSpan(0, 6)).toBe(1);
  });
});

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
