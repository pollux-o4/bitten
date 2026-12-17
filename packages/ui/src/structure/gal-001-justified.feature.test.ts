import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { clampRatio, type Justified, justify, offsetWindow, type Row } from './photo-flow';

const feature = await loadFeature('apps/web/features/GAL-001-justified.feature');
const GAP = 4;
const nums = (s: string | undefined) => (s ?? '').split(',').map(Number);

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('gal_001_justify 줄마다 폭을 채우고 원본 비율을 지킨다', ({ Given, When, Then, And }, ex) => {
    let ratios: number[] = [];
    let j: Justified;
    const width = Number(ex['폭']);
    Given('폭 {string}, 목표 줄 높이 {string}, 간격 4에 비율 {string} 사진들이 있다', () => {
      ratios = nums(ex['비율']);
    });
    When('줄 배치를 계산하면', () => {
      j = justify(ratios, width, Number(ex['목표']), GAP);
    });
    Then('줄마다 사진 수는 {string}이다', () => {
      expect(j.rows.map((r) => r.end - r.start).join(',')).toBe(ex['줄']);
    });
    And('마지막 줄을 뺀 줄은 폭을 꽉 채우고 사진마다 폭/높이가 원본 비율이다', () => {
      for (const r of j.rows.slice(0, -1)) {
        const last = r.end - 1;
        expect((j.x[last] ?? 0) + (j.w[last] ?? 0)).toBeCloseTo(width, 3);
      }
      for (const r of j.rows)
        for (let i = r.start; i < r.end; i++) expect((j.w[i] ?? 0) / r.h).toBeCloseTo(clampRatio(ratios[i] ?? 1), 6);
    });
  });

  Scenario('gal_001_justify_tail 마지막 줄은 늘이지 않아 한두 장이 거대해지지 않는다', ({ Given, When, Then }) => {
    let j: Justified;
    Given('폭 1000, 목표 줄 높이 300, 간격 4에 비율 "1,1,1,1" 사진들이 있다', () => {});
    When('줄 배치를 계산하면', () => {
      j = justify([1, 1, 1, 1], 1000, 300, GAP);
    });
    Then('마지막 줄 높이는 목표 줄 높이 300이다', () => {
      expect(j.rows.at(-1)?.h).toBe(300);
    });
  });

  Scenario('gal_001_justify_extreme 극단 비율도 줄을 무너뜨리지 않는다', ({ Given, When, Then }) => {
    let j: Justified;
    Given('폭 1000, 목표 줄 높이 300, 간격 4에 비율 "8,0.1,1" 사진들이 있다', () => {});
    When('줄 배치를 계산하면', () => {
      j = justify([8, 0.1, 1], 1000, 300, GAP);
    });
    Then('모든 줄 높이는 목표의 절반에서 두 배 사이다', () => {
      for (const r of j.rows) expect(r.h).toBeGreaterThanOrEqual(150), expect(r.h).toBeLessThanOrEqual(600);
    });
  });

  Scenario('gal_001_justify_window 화면 근처 줄만 고른다', ({ Given, When, Then }) => {
    let rows: Row[] = [];
    let win: readonly [number, number];
    Given('줄 위치가 0,100,200,…,9900인 100줄이 있다', () => {
      rows = Array.from({ length: 100 }, (_, i) => ({ start: i, end: i + 1, top: i * 100, h: 96 }));
    });
    When('묶음 위끝이 화면 위로 3000px 올라가 있고 화면 높이가 800이면', () => {
      win = offsetWindow(-3000, rows, 800);
    });
    Then('그릴 줄은 22번부터 46번 전까지다', () => {
      expect(win).toEqual([22, 46]);
    });
  });
});
