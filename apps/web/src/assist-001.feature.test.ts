import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ChatMoodTurn, chatMood, grubPixelCount, grubShapes, type LinkPhase, linkMood } from '@bitten/ui';
import { expect } from 'vitest';
import { type AssistFormState, assistFormView } from './lib/assist-form.ts';

// ASSIST-001 설정 카드 사례의 정본은 features/ASSIST-001.feature.
const feature = await loadFeature('apps/web/features/ASSIST-001.feature');
const idle: AssistFormState = { keyOpened: false, hasKey: false, keyDraft: '', canToggle: false, on: false };

type Chat = readonly [turns: readonly ChatMoodTurn[], streaming: boolean];
const q: ChatMoodTurn = { role: 'user', content: '질문' };
const chat: Record<string, Chat> = {
  '쉬는 중': [[q, { role: 'assistant', content: '답' }], false],
  '첫 글자를 기다리는 중': [[q, { role: 'assistant', content: '' }], true],
  '사진을 붙인 말에 답을 기다림': [
    [
      { ...q, images: ['a'] },
      { role: 'assistant', content: '' },
    ],
    true,
  ],
  '답을 받는 중': [[q, { role: 'assistant', content: '안녕' }], true],
  '마지막 답이 실패': [[q, { role: 'assistant', content: '', error: '실패' }], false],
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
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

  ScenarioOutline('채팅 중 Grub은 대화 상태를 표정으로 알린다', ({ Given, Then }, v) => {
    let input: Chat;
    Given('대화가 <상태>이다', () => {
      input = chat[v.상태] as Chat;
    });
    Then('Grub 표정은 <표정>이다', () => expect(chatMood(...input)).toBe(v.표정));
  });

  ScenarioOutline('설정 카드의 Grub은 연결 단계를 표정으로 알린다', ({ Given, Then }, v) => {
    let phase: LinkPhase;
    Given('연결 단계가 <단계>이다', () => {
      phase = v.단계 as LinkPhase;
    });
    Then('Grub 표정은 <표정>이다', () => expect(linkMood(phase)).toBe(v.표정));
  });

  Scenario('Grub 그림은 같은 색 가로 칸을 한 조각으로 합쳐 그린다', ({ Given, Then }) => {
    let shapes: ReturnType<typeof grubShapes>;
    Given('쉬는 Grub의 첫 그림', () => {
      shapes = grubShapes('idle');
    });
    Then('조각 수는 칸 수의 절반 이하이고 덮는 칸 수는 같다', () => {
      expect(shapes.length * 2).toBeLessThanOrEqual(grubPixelCount('idle'));
      expect(shapes.reduce((n, s) => n + s.w, 0)).toBe(grubPixelCount('idle'));
    });
  });
});
