// PLAN-001: 계획 상태의 정본은 코드(테스트). 검사 줄과 손 상태가 겹치거나 둘 다 없는 계획을 막는다.
import {
  doneMilestones,
  missingRefactor,
  type PlanRow,
  planStatus,
  proseLines,
  screensOf,
  staleGoalRefs,
} from '../plan.ts';
import type { Rule } from '../rule.ts';
import { plans, read, sources, specs, storyPaths, testedSpecIds, testNames } from '../source.ts';

const SPEC_ID = /^[A-Z]+-\d{3}$/;

const specFile = (id: string): string | undefined => specs().find((f) => f.includes(`/${id}--`));
/** 명세가 끝났는가: 검증 테스트가 있고, 명세가 선언한 검수 화면이 모두 있다. */
const specDone = (id: string): boolean => {
  const file = specFile(id);
  return testedSpecIds().has(id) && (!file || screensOf(read(file)).every((t) => storyPaths().has(t)));
};

/** 검사 하나가 저장소에 있는가: 명세 ID는 검증 테스트·검수 화면이, 이름은 그 접두로 시작하는 테스트가. */
const checkExists = (check: string): boolean =>
  SPEC_ID.test(check) ? specDone(check) : testNames().some((n) => n.startsWith(check));

/** 명세 ID를 테스트 이름 표기(`test_002`)로 적어 접두 테스트가 없는 검사: feature 검증은 `TEST-002`로 적어야 잡힌다. */
const specWrittenAsName = (check: string): boolean => {
  const m = /^([a-z]+)_(\d{3})$/.exec(check);
  return !!m && !checkExists(check) && testedSpecIds().has(`${m[1]?.toUpperCase()}-${m[2]}`);
};

export const planRows = (): PlanRow[] => plans().map((file) => ({ file, result: planStatus(read(file), checkExists) }));

/** 남겨 둘 목표 수 상한: 진행 중인 목표만 둔다. */
export const GOAL_MAX = 3;

export const plan: Rule = {
  name: 'plan',
  spec: 'PLAN-001',
  measure() {
    const rows = planRows();
    const bad = (e: string) => rows.filter((r) => 'error' in r.result && r.result.error === e).map((r) => r.file);
    const double = bad('double-source');
    const untracked = bad('untracked');
    const misnamed = rows.flatMap((r) =>
      'missing' in r.result ? r.result.missing.filter(specWrittenAsName).map((c) => `${r.file}: ${c}`) : [],
    );
    // PRD 마일스톤 지도에 있는 목표는 계획 폴더가 있어야 한다(지도만 있고 계획이 없는 빈 목표 금지).
    const goals = new Set(plans().map((f) => f.split('/')[1]));
    const orphan = [...read('docs/product/PRD.md').matchAll(/^\| `(goal-[a-z-]+)`/gm)]
      .map(([, g]) => g ?? '')
      .filter((g) => !goals.has(g));
    // 설계 글이 남은 마일스톤 수: 래칫으로 묶고 손볼 때마다 명세·ADR로 옮긴다(보이스카우트).
    const thick = plans().filter((f) => proseLines(read(f)).length);
    const goalCount = new Set(plans().map((f) => f.split('/')[1])).size;
    return {
      errors: [
        ...(goalCount > GOAL_MAX ? [`목표 ${goalCount}개 > 상한 ${GOAL_MAX}: 진행 중인 목표만 둔다`] : []),
        ...plans()
          .filter((f) => missingRefactor(read(f)))
          .map((f) => `리팩토링 줄 없음 ${f}: \`- 리팩토링: <대상> · <관점>\`을 둔다`),
        ...doneMilestones(rows).map((f) => `끝난 마일스톤 ${f}: 지운다(정본은 ADR·명세)`),
        ...sources({ under: ['apps/', 'packages/', 'docs/', 'scripts/'], ext: /\.(ts|mjs|md)$/ }).flatMap((f) =>
          staleGoalRefs(read(f), goals).map((g) => `${f}: 없는 목표 ${g}를 가리킴(명세·ADR ID로)`),
        ),
      ],
      counts: {
        milestoneProse: thick.length,
        doubleSource: double.length,
        untracked: untracked.length,
        goalWithoutPlan: orphan.length,
        specWrittenAsName: misnamed.length,
      },
      notes: [
        ...double.map((f) => `검사 줄과 상태 줄이 함께 있음: ${f}`),
        ...untracked.map((f) => `상태 정본 없음: ${f}`),
        ...misnamed.map((m) => `명세 ID를 이름 표기로 씀(대문자 ID로): ${m}`),
        ...orphan.map((g) => `PRD 지도에만 있고 계획 없음: ${g}`),
      ],
    };
  },
};
