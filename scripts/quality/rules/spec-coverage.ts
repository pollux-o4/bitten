// SDD·CDD: 모든 명세 ID는 검증 수단이 있어야 한다 — `gen_001` 접두 테스트, 또는 그 ID를 근거로 둔 정적 검사 규칙.
import type { Rule } from '../rule.ts';
import { read, specs, testedSpecIds } from '../source.ts';

/** 대체된 명세(`- 상태: superseded`)는 더 지킬 동작이 없어 검증 대상에서 뺀다. */
const isSuperseded = (file: string) => /^- 상태: superseded\b/m.test(read(file));

export const specCoverage = (checkedSpecs: ReadonlySet<string>): Rule => ({
  name: 'spec-coverage',
  spec: 'TEST-001',
  measure() {
    const tested = testedSpecIds();
    const missing = specs()
      .filter((f) => !isSuperseded(f))
      .map((f) => f.match(/\/([A-Z]+-\d{3})--/)?.[1])
      .filter((id): id is string => !!id && !tested.has(id) && !checkedSpecs.has(id));
    return { counts: { specsWithoutCheck: missing.length }, notes: missing.map((id) => `검증 없는 명세: ${id}`) };
  },
});
