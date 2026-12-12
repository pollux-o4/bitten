// DOC-001: 명세·ADR ID는 저장소에 하나. 문서 간 참조가 ID라서 겹치면 가리키는 쪽을 알 수 없다.
import type { Rule } from '../rule.ts';
import { decisions, specs } from '../source.ts';

const ID = /\/((?:ADR-\d{4})|(?:[A-Z]+-\d{3}))--/;

/** 둘 이상의 파일이 쓰는 ID. 파일 수 n에 O(n). */
export const duplicateIds = (files: readonly string[]): string[] => {
  const seen = new Map<string, number>();
  for (const f of files) {
    const id = ID.exec(f)?.[1];
    if (id) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
};

export const docIds: Rule = {
  name: 'doc-ids',
  spec: 'DOC-001',
  measure() {
    const dup = duplicateIds([...specs(), ...decisions()]);
    return { errors: dup.map((id) => `겹친 문서 ID: ${id}`) };
  },
};
