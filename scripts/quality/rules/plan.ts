// PLAN-001: 계획 상태의 정본은 코드(테스트). 검사 줄과 손 상태가 겹치거나 둘 다 없는 계획을 막는다.
import { lacksScreen, type PlanRow, planStatus, proseLines } from '../plan.ts';
import type { Rule } from '../rule.ts';
import { plans, read, stories, testedSpecIds, testNames } from '../source.ts';

const SPEC_ID = /^[A-Z]+-\d{3}$/;

/** 검사 하나가 저장소에 있는가: 명세 ID는 검증 테스트가, 이름은 그 접두로 시작하는 테스트가. */
let titles: Set<string> | undefined;
/** Storybook 제목 전체(`title: '...'`). */
const storyTitles = (): Set<string> =>
  (titles ??= new Set(stories().flatMap((f) => [...read(f).matchAll(/title: '([^']+)'/g)].map(([, t]) => t ?? ''))));

const checkExists = (check: string): boolean =>
  check.startsWith('App/')
    ? storyTitles().has(check)
    : SPEC_ID.test(check)
      ? testedSpecIds().has(check)
      : testNames().some((n) => n.startsWith(check));

/** 명세 ID를 테스트 이름 표기(`test_002`)로 적어 접두 테스트가 없는 검사: feature 검증은 `TEST-002`로 적어야 잡힌다. */
const specWrittenAsName = (check: string): boolean => {
  const m = /^([a-z]+)_(\d{3})$/.exec(check);
  return !!m && !checkExists(check) && testedSpecIds().has(`${m[1]?.toUpperCase()}-${m[2]}`);
};

export const planRows = (): PlanRow[] => plans().map((file) => ({ file, result: planStatus(read(file), checkExists) }));

/** 남겨 둘 목표 수 상한: 끝난 오래된 목표는 plan/goal-old/로 옮긴다. */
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
        ...plans()
          .filter((f) => lacksScreen(read(f)))
          .map((f) => `화면 줄 없음(검수 화면 또는 \`없음(이유)\`): ${f}`),
        ...(goalCount > GOAL_MAX
          ? [`목표 ${goalCount}개 > 상한 ${GOAL_MAX}: 오래된 목표를 plan/goal-old/로 옮긴다`]
          : []),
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
