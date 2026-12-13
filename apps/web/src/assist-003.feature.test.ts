import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { AssistSettingsDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { assistLinkRows, modelChoice } from './lib/assist-form.ts';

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

  Scenario('고치기 폼은 저장된 모델을 바로 보인다', ({ Given, Then }) => {
    let view: ReturnType<typeof modelChoice>;
    Given('모델 "deepseek"로 저장된 연결을 고친다', () => {
      view = modelChoice('deepseek');
    });
    Then('모델 칸에 "deepseek"가 바로 보인다', () =>
      expect(view).toEqual({ model: 'deepseek', options: ['deepseek'] }),
    );
  });

  Scenario('저장된 모델이 목록에 있으면 유지한다', ({ Given, Then }) => {
    let view: ReturnType<typeof modelChoice>;
    Given('저장된 모델이 "b"이고 서버 목록이 "a,b,c"다', () => {
      view = modelChoice('b', ['a', 'b', 'c']);
    });
    Then('고른 모델은 "b"이고 선택 칸이 열린다', () => expect(view).toEqual({ model: 'b', options: ['a', 'b', 'c'] }));
  });

  Scenario('저장된 모델이 목록에 없으면 첫 모델을 고른다', ({ Given, Then }) => {
    let view: ReturnType<typeof modelChoice>;
    Given('저장된 모델이 "x"이고 서버 목록이 "a"다', () => {
      view = modelChoice('x', ['a']);
    });
    Then('고른 모델은 "a"이고 선택 칸은 닫힌다', () => expect(view).toEqual({ model: 'a', options: undefined }));
  });
});
