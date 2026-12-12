// 복붙 중복 래칫(jscpd). 측정만 하고 상한은 엔진이 본다. 인지 복잡도는 Biome 규칙(오류)이 맡는다.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Rule } from '../rule.ts';

const ROOTS = ['apps', 'packages', 'scripts'];
const bin = (name: string): string => join('node_modules', '.bin', name);

const run = (cmd: string, args: readonly string[]): string => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (err) {
    // 발견이 있으면 0이 아닌 코드로 끝나도 출력은 정상이다.
    const out = (err as { stdout?: string }).stdout;
    if (out) return out;
    throw err;
  }
};

type Clone = { firstFile: { name: string; start: number }; secondFile: { name: string; start: number } };
/** 복붙 줄 수. 설정(최소 크기·제외 경로)은 `.jscpd.json` 한 곳. */
export const duplication: Rule = {
  name: 'duplication',
  spec: 'TEST-001',
  measure() {
    const dir = mkdtempSync(join(tmpdir(), 'jscpd-'));
    try {
      run(bin('jscpd'), [...ROOTS, '--reporters', 'json', '--output', dir, '--silent']);
      const report = JSON.parse(readFileSync(join(dir, 'jscpd-report.json'), 'utf8')) as {
        statistics: { total: { duplicatedLines: number } };
        duplicates: Clone[];
      };
      const notes = report.duplicates.map(
        (c) => `${c.firstFile.name}:${c.firstFile.start} ↔ ${c.secondFile.name}:${c.secondFile.start}`,
      );
      return { counts: { duplicatedLines: report.statistics.total.duplicatedLines }, notes };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
};
