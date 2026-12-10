// UI-006: 모션 규칙 검사. 금지(0건) + 래칫(상한) + 목록 연결(코드의 v-* 이름이 명세·motion.css에 있음).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN = ['apps/web/src', 'packages/ui/src'];
const SPEC = readFileSync(join(ROOT, 'docs/specs/quality/UI-006--interaction-motion.md'), 'utf8');
const MOTION = readFileSync(join(ROOT, 'packages/ui/src/tokens/motion.css'), 'utf8');
const LIMIT = JSON.parse(readFileSync(join(ROOT, 'scripts/motion-ratchet.json'), 'utf8'));

const files = [];
const walk = (dir) => {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (statSync(f).isDirectory()) walk(f);
    else if (/\.(vue|css|ts)$/.test(e) && !/\.(test|spec|stories)\.ts$/.test(e)) files.push(f);
  }
};
for (const d of SCAN) walk(join(ROOT, d));

const errors = [];
const counts = { rawDuration: 0, spring: 0 };
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
// transition/animation 선언 하나(세미콜론·중괄호·따옴표까지)
const DECL = /(?:^|[\s{;'"])(transition|animation)(?:-duration|-timing-function)?\s*:\s*([^;}"']+)/g;

for (const f of files) {
  const rel = relative(ROOT, f);
  const src = stripComments(readFileSync(f, 'utf8'));
  // 스타일만 본다: .vue는 <style> 블록, .css는 전체(템플릿의 :hover 속성 바인딩을 오인하지 않게).
  const styleOnly = rel.endsWith('.ts')
    ? ''
    : rel.endsWith('.css')
      ? src
      : [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

  for (const m of styleOnly.matchAll(DECL)) {
    const [, kind, value] = m;
    if (/^\s*all\b/.test(value)) errors.push(`${rel}: transition: all 금지 — 속성을 적는다`);
    if (/\bease-in\b(?!-)/.test(value)) errors.push(`${rel}: ease-in 금지 — --ease-out 또는 --ease-in-out`);
    const raw = value.match(/(?<![\w-])\d*\.?\d+m?s\b/g) ?? [];
    const loop = kind === 'animation' && /\binfinite\b/.test(value);
    if (raw.some((r) => !/^0m?s$/.test(r)) && !loop) counts.rawDuration += 1;
    if (/var\(--spring\)/.test(value)) counts.spring += 1;
  }

  // 마우스 올림 효과는 hover 미디어 쿼리 안에서만(새 위반을 막는 금지 규칙).
  if (!rel.endsWith('.ts')) {
    const outside = styleOnly.replace(/@media\s*\(hover:\s*hover\)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    if (/:hover\b/.test(outside)) counts.hoverUngated = (counts.hoverUngated ?? 0) + 1;
  }

  for (const m of src.matchAll(/<(?:Transition|TransitionGroup)\b[^>]*\bname="(v-[\w-]+)"/g)) {
    const name = m[1];
    if (!SPEC.includes(`\`${name}\``)) errors.push(`${rel}: 전환 '${name}'이 UI-006 목록에 없다`);
    if (!MOTION.includes(`.${name}-enter-active`)) errors.push(`${rel}: 전환 '${name}'이 motion.css에 없다`);
  }
}

// 목록 표의 `검증` 열: 적힌 테스트 이름이 실제로 있어야 하고, 미검증 줄 수는 래칫으로 묶는다.
const TESTS = [];
const walkTests = (dir) => {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (e === 'node_modules') continue;
    if (statSync(f).isDirectory()) walkTests(f);
    else if (/\.(test|spec)\.ts$/.test(e)) TESTS.push(readFileSync(f, 'utf8'));
  }
};
for (const d of ['apps', 'packages']) walkTests(join(ROOT, d));
const testSrc = TESTS.join('\n');
const table = SPEC.slice(SPEC.indexOf('## 목록'), SPEC.indexOf('## 공용 전환 이름'))
  .split('\n')
  .filter((l) => l.startsWith('|'));
const col = (table[0] ?? '').split('|').findIndex((c) => c.trim() === '검증');
if (col < 0) errors.push('UI-006 목록에 검증 열이 없다');
counts.unverified = 0;
for (const row of table.slice(2)) {
  const cells = row.split('|');
  const v = cells[col]?.trim() ?? '';
  if (v === '미검증') counts.unverified += 1;
  for (const [, id] of v.matchAll(/`([a-z0-9_]+)`/g)) {
    if (!testSrc.includes(id)) errors.push(`UI-006 '${cells[1]?.trim()}': 테스트 '${id}'가 없다`);
  }
  if (v !== '미검증' && !/`[a-z0-9_]+`/.test(v)) errors.push(`UI-006 '${cells[1]?.trim()}': 검증 칸이 비었다`);
}

for (const [key, max] of Object.entries(LIMIT)) {
  const n = counts[key] ?? 0;
  if (n > max) errors.push(`래칫 초과: ${key}=${n} > ${max} (scripts/motion-ratchet.json, UI-006)`);
}

if (errors.length) {
  process.stderr.write(`${errors.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(
  `Motion OK: ${Object.entries(LIMIT)
    .map(([k, max]) => `${k}=${counts[k] ?? 0}<=${max}`)
    .join(', ')}\n`,
);
