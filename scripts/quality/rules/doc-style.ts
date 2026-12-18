// DOC-002: 마크다운 문서의 서술어미 문장 수를 파일별 래칫으로 묶고, 이번에 고친 문서는 0을 요구한다.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { Rule } from '../rule.ts';
import { read } from '../source.ts';

const ENDING = /[가-힣](?:다|요)(?=(?:\([^)\n]*\))?(?:[.!?:]|\s*$))/gm;

/** 코드 블록·인라인 코드·HTML 주석·링크 주소를 뺀 본문에서 서술어미로 끝나는 문장을 센다. */
export const predicateEndings = (md: string): number =>
  md
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/\]\([^)]*\)/g, ']')
    .match(ENDING)?.length ?? 0;

const git = (args: readonly string[]): string[] =>
  execFileSync('git', args, { encoding: 'utf8' })
    .split('\n')
    .filter((f) => f.endsWith('.md') && existsSync(f));

export const docStyle: Rule = {
  name: 'doc-style',
  spec: 'DOC-002',
  measure() {
    const counts: Record<string, number> = {};
    for (const f of git(['ls-files', '-co', '--exclude-standard', '--', '*.md'])) {
      const n = predicateEndings(read(f));
      if (n > 0) counts[f] = n;
    }
    const touched = new Set([
      ...git(['diff', '--name-only', 'HEAD']),
      ...git(['ls-files', '-o', '--exclude-standard', '--', '*.md']),
    ]);
    const errors = [...touched]
      .filter((f) => counts[f])
      .map((f) => `${f}: 고친 문서는 서술어미 0 (${counts[f]}곳, 보이스카우트)`);
    const notes = Object.entries(counts).map(([f, n]) => `${f}: 서술어미 ${n}곳`);
    return { counts, errors, notes };
  },
};
