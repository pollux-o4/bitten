// 소스 크기·미룬 작업 래칫.
import type { Rule } from '../rule.ts';
import { gitGrep, read, sources } from '../source.ts';

const LINE_LIMIT = 300;
/** 파일 줄 수 상한. 넘은 파일만 파일별 상한을 둔다. */
export const fileSize: Rule = {
  name: 'file-size',
  spec: 'TEST-001',
  defaultCap: LINE_LIMIT,
  measure() {
    const counts: Record<string, number> = {};
    for (const f of sources({ under: ['apps/', 'packages/'], ext: /\.(ts|vue)$/, skip: /\/copy\/[a-z]{2}\.ts$/ })) {
      const lines = read(f).split('\n').length - 1;
      if (lines > LINE_LIMIT) counts[f] = lines;
    }
    return { counts };
  },
};

/** 미룬 기술 제약(`shortcut:` 주석) 개수. */
export const shortcuts: Rule = {
  name: 'shortcuts',
  spec: 'TEST-001',
  measure() {
    const hits = gitGrep(['-n', 'shortcut:', '--', 'apps', 'packages']);
    return { counts: { shortcuts: hits.length }, notes: hits };
  },
};
