import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowOptionDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { headParts } from './lib/panelHead';
import { isWideOption } from './lib/workflowSections';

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

  ScenarioOutline('wf_002_panel_cell 짧은 숫자만 둘씩 나란히, 나머지는 한 줄 전체', ({ Given, Then }, ex) => {
    let o = {} as WorkflowOptionDto;
    Given('값이 종류 {string}, 값 {string}, 고르기 {string}이다', () => {
      const kind = ex['종류'] as WorkflowOptionDto['kind'];
      const value = kind === 'number' ? Number(ex['값']) : kind === 'boolean' ? true : ex['값'];
      o = {
        key: '1.x',
        node: '1',
        input: 'x',
        type: 'T',
        kind,
        value,
        role: 'etc',
        ...(ex['고르기'] === '예' ? { choices: ['a'] } : {}),
      };
    });
    Then('한 줄 전체 여부는 {string}이다', () => {
      expect(isWideOption(o)).toBe(ex['전체'] === '예');
    });
  });
});
