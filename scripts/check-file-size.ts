// 소스 파일 줄 수 상한(래칫). 새 파일은 LIMIT 이하, 이미 넘은 파일은 기록한 상한에서 줄이기만 한다.
// 상한을 낮출 때: node scripts/check-file-size.ts --update (올리거나 새로 추가하지는 않는다)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const LIMIT = 300;
const RATCHET = new URL('./file-size-ratchet.json', import.meta.url);
const caps = JSON.parse(readFileSync(RATCHET, 'utf8')) as Record<string, number>;
const counted = /\.(ts|vue)$/;
/** 테스트·스토리와, 로직 없이 늘어나는 문구 사전은 뺀다. */
const skipped = /\.(test|spec|stories)\.ts$|\/stories\/|\/copy\/ko\.ts$/;

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'apps', 'packages'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => counted.test(f) && !skipped.test(f) && existsSync(f));
const over = new Map<string, number>();
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n').length - 1;
  if (lines > LIMIT) over.set(f, lines);
}

if (process.argv.includes('--update')) {
  const next = Object.entries(caps).flatMap(([f, cap]) => {
    const lines = over.get(f);
    return lines === undefined ? [] : [[f, Math.min(cap, lines)]];
  });
  writeFileSync(RATCHET, `${JSON.stringify(Object.fromEntries(next), null, 2)}\n`);
  process.exit(0);
}

const grown = [...over].filter(([f, lines]) => lines > (caps[f] ?? LIMIT));
// 줄어든 파일의 옛 상한이 남으면 그만큼 다시 커질 수 있다.
const stale = Object.entries(caps).filter(([f, cap]) => (over.get(f) ?? 0) < cap);
for (const [f, lines] of grown) console.error(`${f}: ${lines}줄 > 상한 ${caps[f] ?? LIMIT}`);
for (const [f, cap] of stale) console.error(`${f}: 상한 ${cap}을 낮출 수 있다 (--update)`);
if (grown.length || stale.length) process.exit(1);
