import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { memberName } from '@bitten/contracts';
import { type MemberValues, memberValues } from '@bitten/domain';
import { expect } from 'vitest';

// SHARE-001 사례의 정본은 features/SHARE-001.feature. HTTP 항목은 host 구현 때 이 파일에 사례를 더한다.
const feature = await loadFeature('apps/host/features/SHARE-001.feature');
const published = { exposed: ['6.text', '3.seed'], values: { '3.steps': 20 } };
const input: Record<string, string> = {
  공백민지: '  민지 ',
  공백만: '   ',
  '21자': '가'.repeat(21),
  이모지20: '😀'.repeat(20),
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got: MemberValues;
  Scenario('참여자는 공개된 바꿀 값만 보낸다', ({ Given, When, Then }) => {
    Given('제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다', () => {});
    When('참여자가 프롬프트만 보내면', () => {
      got = memberValues(published, { '6.text': '고양이' });
    });
    Then('프롬프트와 제공자 고정값이 함께 실린다', () =>
      expect(got).toEqual({ ok: { '3.steps': 20, '6.text': '고양이' } }),
    );
  });

  ScenarioOutline('공개하지 않은 키가 하나라도 섞이면 통째로 거절한다', ({ Given, When, Then }, ex) => {
    Given('제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다', () => {});
    When('참여자가 "<키>"를 섞어 보내면', () => {
      got = memberValues(published, { '6.text': 'a', [ex.키]: 1 });
    });
    Then('그 키만 거절 사유로 돌아온다', () => expect(got).toEqual({ rejected: [ex.키] }));
  });

  ScenarioOutline('참여는 이름 하나만 묻는다', ({ When, Then }, ex) => {
    let name: ReturnType<typeof memberName>;
    When('참여자가 이름 "<입력>"을 넣으면', () => {
      name = memberName(input[ex.입력] ?? ex.입력);
    });
    Then('결과는 "<결과>"다', () => {
      const want =
        ex.결과 === '20글자'
          ? { ok: input.이모지20 }
          : ex.결과 in { empty: 1, long: 1 }
            ? { rejected: ex.결과 }
            : { ok: ex.결과 };
      expect(name).toEqual(want);
    });
  });
});
