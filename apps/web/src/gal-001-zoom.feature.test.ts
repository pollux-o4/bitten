import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type Frame, pan, settle, toggleAt, UNZOOMED, type Zoom, zoomAt } from './lib/zoom';

const feature = await loadFeature('apps/web/features/GAL-001-zoom.feature');

describeFeature(feature, ({ Background, Scenario }) => {
  let f: Frame;
  let z: Zoom = UNZOOMED;
  const at = (p: number, s: Zoom, k: 'x' | 'y') => s[k] + s.s * p;
  Background(({ Given }) => {
    Given('무대 400x600 에 사진 400x300 이 맞춰져 있다', () => {
      f = { stage: { w: 400, h: 600 }, pic: { w: 400, h: 300 } };
      z = UNZOOMED;
    });
  });

  Scenario('gal_001_zoom_focal 확대해도 손가락 아래 점은 제자리다', ({ When, Then }) => {
    When('중심에서 (100, 50) 지점을 3배로 확대하면', () => {
      z = zoomAt(z, 3, 100, 50, f);
    });
    Then('그 지점은 화면에서 (100, 50) 그대로다', () => {
      // 확대 전 (100,50)이던 사진 위 점 = 사진 좌표 (100,50)
      expect(at(100, z, 'x')).toBeCloseTo(100);
      expect(at(50, z, 'y')).toBeCloseTo(50);
    });
  });

  Scenario('gal_001_zoom_double_tap 두 번 탭은 그 점 확대, 다시 두 번 탭은 원래대로', ({ When, Then }) => {
    When('(120, 0) 지점을 두 번 탭하면', () => {
      z = toggleAt(z, 120, 0, f);
    });
    Then('배율은 2.5 다', () => expect(z.s).toBe(2.5));
    When('다시 두 번 탭하면', () => {
      z = toggleAt(z, 0, 0, f);
    });
    Then('배율은 1 이고 가운데다', () => expect(z).toEqual(UNZOOMED));
  });

  Scenario('gal_001_zoom_edges 끌어도 사진 가장자리는 무대 안쪽으로 들어오지 않는다', ({ Given, When, Then }) => {
    Given('2배로 확대했다', () => {
      z = zoomAt(z, 2, 0, 0, f);
    });
    When('오른쪽으로 1000 끌고 놓으면', () => {
      z = settle(pan(z, 1000, 0, f), f);
    });
    Then('사진 왼쪽 끝이 무대 왼쪽 끝에 붙는다', () => {
      expect(at(-200, z, 'x')).toBeCloseTo(-200);
    });
  });

  Scenario('gal_001_zoom_rubber 끄는 동안 한계 밖은 고무줄처럼 덜 따라온다', ({ Given, When, Then }) => {
    Given('2배로 확대했다', () => {
      z = zoomAt(z, 2, 0, 0, f);
    });
    When('오른쪽으로 1000 끄는 중이면', () => {
      z = pan(z, 1000, 0, f);
    });
    Then('한계보다 멀리 가지만 무대 폭보다 덜 넘친다', () => {
      expect(z.x).toBeGreaterThan(200);
      expect(z.x).toBeLessThan(200 + 400);
    });
  });

  Scenario('gal_001_zoom_floor 1배보다 작게 줄였다 놓으면 원래대로', ({ When, Then }) => {
    When('중심을 0.8배로 줄이고 놓으면', () => {
      z = settle(zoomAt(z, 0.8, 0, 0, f, true), f);
    });
    Then('배율은 1 이고 가운데다', () => expect(z).toEqual(UNZOOMED));
  });

  Scenario('gal_001_zoom_max 최대 배율을 넘지 않는다', ({ When, Then }) => {
    When('중심을 10배로 확대하면', () => {
      z = zoomAt(z, 10, 0, 0, f);
    });
    Then('배율은 4 다', () => expect(z.s).toBe(4));
  });
});
