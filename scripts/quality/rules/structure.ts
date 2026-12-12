// 구조 품질 래칫: 함수 인지 복잡도(Biome)와 복붙 중복(jscpd). 측정만 하고 상한은 엔진이 본다.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Counts, Rule } from '../rule.ts';

const ROOTS = ['apps', 'packages', 'scripts'];
const bin = (name: string): string => join('node_modules', '.bin', name);

type Diagnostic = { message: string; location: { path: string } };
/** 파일별 초과 점수 합(복잡도 − 15). 줄 번호 대신 파일을 키로 둬 코드 이동에 흔들리지 않는다. */
export const complexityCounts = (diagnostics: readonly Diagnostic[]): Counts => {
  const counts: Counts = {};
  for (const d of diagnostics) {
    const [, score, max] = d.message.match(/of (\d+) detected \(max: (\d+)\)/) ?? [];
    if (!score || !max) continue;
    const path = d.location.path;
    counts[path] = (counts[path] ?? 0) + Number(score) - Number(max);
  }
  return counts;
};

const run = (cmd: string, args: readonly string[]): string => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (err) {
    // 진단이 있으면 0이 아닌 코드로 끝나도 출력은 정상이다.
    const out = (err as { stdout?: string }).stdout;
    if (out) return out;
    throw err;
  }
};

export const complexity: Rule = {
  name: 'complexity',
  spec: 'TEST-001',
  measure() {
    const out = run(bin('biome'), [
      'lint',
      '--only=complexity/noExcessiveCognitiveComplexity',
      '--reporter=json',
      '--max-diagnostics=none',
      ...ROOTS,
    ]);
    const counts = complexityCounts((JSON.parse(out) as { diagnostics: Diagnostic[] }).diagnostics);
    return { counts, notes: ['함수를 단계별로 나누거나 분기를 표(Strategy)로 옮긴다'] };
  },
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
