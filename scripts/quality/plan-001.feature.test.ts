import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { lacksScreen, type PlanStatus, planStatus, proseLines } from './plan.ts';

// PLAN-001 사례의 정본은 features/PLAN-001.feature.
const feature = await loadFeature('scripts/quality/features/PLAN-001.feature');
const has = (names: string) => (prefix: string) => names.split(' ').some((n) => n.startsWith(prefix));

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('검사 줄의 테스트가 얼마나 있는지로 상태를 정한다', ({ Given, And, When, Then }, v) => {
    let md = '';
    let got: PlanStatus;
    Given('검사 줄이 "<검사>"인 마일스톤', () => {
      md = `# m1\n\n- 목표: \`goal-x\`\n- 검사: ${v.검사}\n`;
    });
    And('저장소 테스트 이름에 "gal_001_list"와 "gal_002_trash"가 있다', () => {});
    When('상태를 계산하면', () => {
      got = planStatus(md, has('gal_001_list gal_002_trash'));
    });
    Then('상태는 "<상태>"다', () => expect(got).toMatchObject({ status: v.상태, source: 'tests' }));
  });

  Scenario('검사 줄이 있으면 손으로 쓴 상태 줄은 두 번째 정본이라 거부한다', ({ Given, When, Then }) => {
    let got: PlanStatus;
    Given('검사 줄과 "상태: todo" 줄이 함께 있는 마일스톤', () => {});
    When('상태를 계산하면', () => {
      got = planStatus('- 목표: `x` · 상태: todo\n- 검사: gal_001\n', has('gal_001_a'));
    });
    Then('이중 정본 오류다', () => expect(got).toMatchObject({ error: 'double-source' }));
  });

  Scenario('검사로 못 재는 마일스톤은 손으로 쓴 상태를 그대로 쓴다', ({ Given, When, Then }) => {
    let got: PlanStatus;
    Given('검사 줄 없이 "상태: in-progress"만 있는 마일스톤', () => {});
    When('상태를 계산하면', () => {
      got = planStatus('- 목표: `x` · 상태: in-progress\n', has(''));
    });
    Then('상태는 "in-progress"이고 출처는 수동이다', () =>
      expect(got).toMatchObject({ status: 'in-progress', source: 'manual' }),
    );
  });

  ScenarioOutline('마일스톤은 머리 필드만 두고 설계 글은 명세·ADR에 둔다', ({ Given, When, Then }, v) => {
    let md = '';
    let got = -1;
    Given('본문이 "<본문>"인 마일스톤', () => {
      md = `# m1\n\n${v.본문.replaceAll('\\n', '\n')}\n`;
    });
    When('형식을 검사하면', () => {
      got = proseLines(md).length;
    });
    Then('설명 글 줄은 <개수>개다', () => expect(got).toBe(Number(v.개수)));
  });

  Scenario('화면 줄에 적은 검수 화면도 있어야 done이다', ({ Given, And, When, Then }) => {
    let got: PlanStatus;
    const md = '- 화면: `App/갤러리/공용`\n- 검사: gal_001\n';
    Given('검사 줄이 "gal_001"이고 화면 줄이 "`App/갤러리/공용`"인 마일스톤', () => {});
    And('저장소 테스트 이름에 "gal_001_list"가 있고 그 화면은 없다', () => {});
    When('상태를 계산하면', () => {
      got = planStatus(md, has('gal_001_list'));
    });
    Then('상태는 "in-progress"이고 남은 검사는 "App/갤러리/공용"이다', () =>
      expect(got).toMatchObject({ status: 'in-progress', missing: ['App/갤러리/공용'] }),
    );
  });

  Scenario('화면 줄이 없는 마일스톤은 거부한다', ({ Given, When, Then }) => {
    let got = false;
    Given('화면 줄 없이 검사 줄만 있는 마일스톤', () => {});
    When('형식을 검사하면', () => {
      got = lacksScreen('- 검사: gal_001\n');
    });
    Then('화면 줄 없음이다', () => expect(got).toBe(true));
  });
});
