import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { clipToSmall } from './lib/surfaceMorph';

const feature = await loadFeature('apps/web/features/WF-003-bar.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline(
    'wf_003_bar_clip 큰 면을 작은 면 크기만 남기도록 자른다(왼쪽 위 기준, 알약 끝)',
    ({ Given, Then }, ex) => {
      const n = (k: string) => Number(ex[k]);
      let clip = '';
      Given('작은 면 <작은폭>x<작은높이>, 큰 면 <큰폭>x<큰높이>이다', () => {
        clip = clipToSmall({ width: n('작은폭'), height: n('작은높이') }, { width: n('큰폭'), height: n('큰높이') });
      });
      Then('자르기는 {string}이다', () => {
        expect(clip).toBe(ex['자르기']);
      });
    },
  );
});
