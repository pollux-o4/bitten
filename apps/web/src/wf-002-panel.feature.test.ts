import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { headParts } from './lib/panelHead';

const feature = await loadFeature('apps/web/features/WF-002-panel.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('wf_002_panel_fold 떠 있는 패널을 접으면 제목과 펼치기만 남는다', ({ Given, When, Then }, ex) => {
    let floating = false;
    let folded = false;
    let parts = '';
    Given('패널이 {string}이고 접힘이 {string}이다', () => {
      floating = ex['놓임'] === '떠있음';
      folded = ex['접힘'] === '예';
    });
    When('머리 부품을 정하면', () => {
      parts = [...headParts(floating, folded)].join(',');
    });
    Then('보이는 부품은 {string}이다', () => {
      expect(parts).toBe(ex['부품']);
    });
  });
});
