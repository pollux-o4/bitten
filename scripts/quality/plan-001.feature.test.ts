import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import {
  doneMilestones,
  missingRefactor,
  type PlanRow,
  type PlanStatus,
  planStatus,
  proseLines,
  screensOf,
  staleGoalRefs,
} from './plan.ts';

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

  Scenario('명세가 선언한 검수 화면을 찾는다', ({ Given, When, Then, And }) => {
    let got: string[] = [];
    const md =
      '# X\n\n## 화면(검수: `App/설정/방` · `App/홈/초대`)\n- 문구 `App/아님`\n- 명세 `검수:` 줄은 `App/<탭>`\n';
    Given('"## 화면(검수: `App/설정/방` · `App/홈/초대`)" 줄이 있는 명세', () => {});
    When('검수 화면을 읽으면', () => {
      got = screensOf(md);
    });
    Then('화면은 "App/설정/방"와 "App/홈/초대"다', () => expect(got).toEqual(['App/설정/방', 'App/홈/초대']));
    And('본문 줄에서 말한 「검수:」는 화면이 아니다', () => expect(got).not.toContain('App/<탭>'));
  });

  Scenario('끝난 마일스톤은 지울 대상이다', ({ Given, When, Then }) => {
    let rows: PlanRow[] = [];
    let got: string[] = [];
    Given('"m1"은 done이고 "m2"는 in-progress다', () => {
      rows = [
        { file: 'plan/goal-a/m1-x.md', result: { status: 'done', source: 'tests', missing: [] } },
        { file: 'plan/goal-a/m2-y.md', result: { status: 'in-progress', source: 'tests', missing: ['x'] } },
      ];
    });
    When('끝난 마일스톤을 찾으면', () => {
      got = doneMilestones(rows);
    });
    Then('지울 대상은 "m1"뿐이다', () => expect(got).toEqual(['plan/goal-a/m1-x.md']));
  });

  Scenario('계획 폴더에 없는 목표를 가리키면 낡은 참조다', ({ Given, When, Then }) => {
    let got: string[] = [];
    Given('계획 폴더에 "goal-pro"만 있다', () => {});
    When('"goal-pro m2와 goal-core/m1 참고" 글을 검사하면', () => {
      got = staleGoalRefs('goal-pro m2와 goal-core/m1 참고', new Set(['goal-pro']));
    });
    Then('낡은 참조는 "goal-core"뿐이다', () => expect(got).toEqual(['goal-core']));
  });

  ScenarioOutline('마일스톤마다 리팩토링 줄이 있어야 한다', ({ Given, When, Then }, ex) => {
    let md = '';
    let missing = false;
    Given('마일스톤 글 "<글>"', () => {
      md = ex.글;
    });
    When('리팩토링 줄을 찾으면', () => {
      missing = missingRefactor(md);
    });
    Then('빠짐 여부는 "<빠짐>"이다', () => expect(missing).toBe(ex.빠짐 === '예'));
  });
});
