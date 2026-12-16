// 정적 품질 검사 단일 진입점. 상한은 ratchet.json 한 곳(SSoT).
//   node scripts/quality/check.ts [규칙…]           모든(또는 지정) 규칙 검사
//   node scripts/quality/check.ts --changed         커밋 전 변경 파일(HEAD 대비·새 파일)의 위반만
//   node scripts/quality/check.ts [규칙…] --update  줄어든 상한만 낮춘다(올리지 않는다)
//   node scripts/quality/check.ts 규칙 --update --baseline  새 규칙의 기존 위반을 현재 값으로 처음 기록
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { type Caps, judge, type Rule } from './rule.ts';
import { comments, fileSize, shortcuts } from './rules/basic.ts';
import { copy } from './rules/copy.ts';
import { deviceNeutral } from './rules/device-neutral.ts';
import { docIds } from './rules/doc-ids.ts';
import { e2eSteps } from './rules/e2e-steps.ts';
import { glossary } from './rules/glossary.ts';
import { motion } from './rules/motion.ts';
import { plan } from './rules/plan.ts';
import { publicBoundary } from './rules/public-boundary.ts';
import { rest } from './rules/rest.ts';
import { specCoverage } from './rules/spec-coverage.ts';
import { duplication } from './rules/structure.ts';
import { trace } from './rules/trace.ts';

const base: Rule[] = [
  fileSize,
  shortcuts,
  comments,
  copy,
  motion,
  deviceNeutral,
  glossary,
  trace,
  plan,
  publicBoundary,
  docIds,
  duplication,
  rest,
  e2eSteps,
];
const rules = [...base, specCoverage(new Set(base.map((r) => r.spec)))];

const RATCHET = new URL('./ratchet.json', import.meta.url);
const caps = JSON.parse(readFileSync(RATCHET, 'utf8')) as Caps;
const args = process.argv.slice(2);
const baseline = args.includes('--baseline');
const update = baseline || args.includes('--update');
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean);
const touched = args.includes('--changed')
  ? [...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')]
  : undefined;
const mine = (f: string) => !touched || touched.some((t) => f.includes(t));
const picked = args.filter((a) => !a.startsWith('--'));
const unknown = picked.filter((n) => !rules.some((r) => r.name === n));
if (unknown.length) {
  console.error(`알 수 없는 규칙: ${unknown.join(', ')} (있는 것: ${rules.map((r) => r.name).join(', ')})`);
  process.exit(2);
}

const failures: string[] = [];
for (const rule of rules.filter((r) => !picked.length || picked.includes(r.name))) {
  const result = rule.measure();
  const outcome = judge(rule, caps[rule.name] ?? {}, result, { baseline });
  if (update) {
    // 낮추기만: 기존 상한보다 큰 값은 judge가 이미 상한으로 자른다.
    if (Object.keys(outcome.lowered).length) caps[rule.name] = outcome.lowered;
    else delete caps[rule.name];
    failures.push(...outcome.failures.filter((f) => !f.includes('낮출 수 있다')));
  } else {
    failures.push(...outcome.failures.filter(mine));
  }
  const counts = Object.entries(result.counts ?? {}).map(([k, n]) => `${k}=${n}`);
  process.stdout.write(`${outcome.failures.length ? '✗' : '✓'} ${rule.name} ${counts.slice(0, 6).join(' ')}\n`);
  for (const w of outcome.warnings) process.stdout.write(`  ⚠ ${w}\n`);
  if (outcome.failures.length) for (const note of result.notes ?? []) process.stdout.write(`  ${note}\n`);
}

if (update) writeFileSync(RATCHET, `${JSON.stringify(caps, null, 2)}\n`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
