import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { navParts } from './lib/mapNav';

const feature = await loadFeature('apps/web/features/WF-003-nav.feature');
const yes = (s: string | undefined) => s === '예';

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('wf_003_nav_parts 화면 폭·높이·보이는 범위에 따라 길잡이 부품을 정한다', ({ Given, Then }, ex) => {
    let at = { compact: false, roomy: false, whole: false };
    Given('좁은 화면 {string}, 높이 여유 {string}, 지도 다 보임 {string}이다', () => {
      at = { compact: yes(ex['좁음']), roomy: yes(ex['여유']), whole: yes(ex['다봄']) };
    });
    Then('길잡이 부품은 {string}이다', () => {
      expect([...navParts(at)].join(',')).toBe(ex['부품']);
    });
  });
});
