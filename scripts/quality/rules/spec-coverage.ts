// SDD·CDD: 모든 명세 ID는 검증 수단이 있어야 한다 — `gen_001` 접두 테스트, 또는 그 ID를 근거로 둔 정적 검사 규칙.
import type { Rule } from '../rule.ts';
import { specs, testedSpecIds } from '../source.ts';

export const specCoverage = (checkedSpecs: ReadonlySet<string>): Rule => ({
  name: 'spec-coverage',
  spec: 'TEST-001',
  measure() {
    const tested = testedSpecIds();
    const missing = specs()
      .map((f) => f.match(/\/([A-Z]+-\d{3})--/)?.[1])
      .filter((id): id is string => !!id && !tested.has(id) && !checkedSpecs.has(id));
    return { counts: { specsWithoutCheck: missing.length }, notes: missing.map((id) => `검증 없는 명세: ${id}`) };
  },
});
