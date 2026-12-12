// PLAN-001: 계획 상태의 정본은 코드(테스트). 검사 줄과 손 상태가 겹치거나 둘 다 없는 계획을 막는다.
import { type PlanRow, planStatus } from '../plan.ts';
import type { Rule } from '../rule.ts';
import { plans, read, testedSpecIds, testNames } from '../source.ts';

const SPEC_ID = /^[A-Z]+-\d{3}$/;

/** 검사 하나가 저장소에 있는가: 명세 ID는 검증 테스트가, 이름은 그 접두로 시작하는 테스트가. */
const checkExists = (check: string): boolean =>
  SPEC_ID.test(check) ? testedSpecIds().has(check) : testNames().some((n) => n.startsWith(check));

export const planRows = (): PlanRow[] => plans().map((file) => ({ file, result: planStatus(read(file), checkExists) }));

export const plan: Rule = {
  name: 'plan',
  spec: 'PLAN-001',
  measure() {
    const rows = planRows();
    const bad = (e: string) => rows.filter((r) => 'error' in r.result && r.result.error === e).map((r) => r.file);
    const double = bad('double-source');
    const untracked = bad('untracked');
    // PRD 마일스톤 지도에 있는 목표는 계획 폴더가 있어야 한다(지도만 있고 계획이 없는 빈 목표 금지).
    const goals = new Set(plans().map((f) => f.split('/')[1]));
    const orphan = [...read('docs/product/PRD.md').matchAll(/^\| `(goal-[a-z-]+)`/gm)]
      .map(([, g]) => g ?? '')
      .filter((g) => !goals.has(g));
    return {
      counts: { doubleSource: double.length, untracked: untracked.length, goalWithoutPlan: orphan.length },
      notes: [
        ...double.map((f) => `검사 줄과 상태 줄이 함께 있음: ${f}`),
        ...untracked.map((f) => `상태 정본 없음: ${f}`),
        ...orphan.map((g) => `PRD 지도에만 있고 계획 없음: ${g}`),
      ],
    };
  },
};
