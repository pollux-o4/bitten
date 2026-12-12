import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { AssistSettingsDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { assistLinkRows } from './lib/assist-form.ts';

// ASSIST-003 사례의 정본은 features/ASSIST-003.feature.
const feature = await loadFeature('apps/web/features/ASSIST-003.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('연결 목록은 쓰는 연결 하나만 표시한다', ({ Given, Then }) => {
    const s: AssistSettingsDto = {
      enabled: true,
      activeId: 'b',
      links: [
        { id: 'a', name: 'localhost:11434', url: 'http://localhost:11434', hasKey: false },
        { id: 'b', name: '원격 PC', url: 'http://100.1.2.3:8080', model: 'gemma', hasKey: true },
      ],
    };
    let rows: ReturnType<typeof assistLinkRows>['rows'];
    Given('연결 두 개가 있고 두 번째를 쓰는 중이다', () => {
      rows = assistLinkRows(s).rows;
    });
    Then('두 번째 행만 쓰는 중으로 표시된다', () => expect(rows.map((r) => r.active)).toEqual([false, true]));
  });

  Scenario('연결이 없으면 추가 폼을 바로 연다', ({ Given, Then }) => {
    let view: ReturnType<typeof assistLinkRows>;
    Given('연결이 하나도 없다', () => {
      view = assistLinkRows({ enabled: false, links: [] });
    });
    Then('추가 폼이 열려 있다', () => expect(view.addOpen).toBe(true));
  });
});
