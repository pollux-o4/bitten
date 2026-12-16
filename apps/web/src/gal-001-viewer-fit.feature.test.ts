import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type Fit, fitAbove } from './lib/viewer-fit';

const feature = await loadFeature('apps/web/features/GAL-001-viewer-fit.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('gal_001_viewer_fit 가림 사이에 맞추되 배치는 바꾸지 않는다', ({ Given, When, Then }, ex) => {
    let fit: Fit = { y: 0, s: 1 };
    let input = { w: 0, h: 0, top: 0, bottom: 0, ratio: 1 };
    Given('화면 "<화면>"에 위 가림 <위>px, 아래 가림 <아래>px, 사진 비율 <비율>이다', () => {
      const [w, h] = String(ex.화면).split('x').map(Number);
      input = { w: w ?? 0, h: h ?? 0, top: Number(ex.위), bottom: Number(ex.아래), ratio: Number(ex.비율) };
    });
    When('맞춤을 구하면', () => {
      fit = fitAbove(input);
    });
    Then('옮김은 <옮김>px, 배율은 <배율>이다', () => {
      expect(fit).toEqual({ y: Number(ex.옮김), s: Number(ex.배율) });
    });
  });
});
