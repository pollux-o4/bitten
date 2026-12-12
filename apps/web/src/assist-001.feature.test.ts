import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type AssistFormState, assistFormView } from './lib/assist-form.ts';

// ASSIST-001 설정 카드 사례의 정본은 features/ASSIST-001.feature.
const feature = await loadFeature('apps/web/features/ASSIST-001.feature');
const idle: AssistFormState = { keyOpened: false, hasKey: false, keyDraft: '', canToggle: false, on: false };

describeFeature(feature, ({ Scenario }) => {
  Scenario('선택 칸인 API 키는 필요할 때만 펼친다', ({ Given, When, Then }) => {
    Given('키가 저장되지 않았고 입력도 없다', () => {});
    Then('키 칸은 접혀 있다', () => expect(assistFormView(idle).keyField).toBe(false));
    When('사용자가 키 추가를 누르거나 키가 저장돼 있으면', () => {});
    Then('키 칸이 보인다', () => {
      for (const s of [{ keyOpened: true }, { hasKey: true }, { keyDraft: 'sk-1' }])
        expect(assistFormView({ ...idle, ...s }).keyField).toBe(true);
    });
  });

  Scenario('스위치는 쓸 수 있을 때만 나타난다', ({ Given, When, Then }) => {
    Given('연결 확인 전이고 꺼져 있다', () => {});
    Then('스위치는 없다', () => expect(assistFormView(idle).toggle).toBe(false));
    When('연결이 확인되면', () => {});
    Then('스위치가 나타난다', () => expect(assistFormView({ ...idle, canToggle: true }).toggle).toBe(true));
  });
});
