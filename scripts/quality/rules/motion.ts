// UI-006: 모션 규칙. 금지(오류) + 래칫(개수) + 목록 연결(코드의 v-* 이름이 명세·motion.css에 있음).
import type { Rule } from '../rule.ts';
import { read, sources, stripComments, testText } from '../source.ts';

const SPEC = 'docs/specs/quality/UI-006--interaction-motion.md';
const MOTION = 'packages/ui/src/tokens/motion.css';
/** transition/animation 선언 하나(세미콜론·중괄호·따옴표까지) */
const DECL = /(?:^|[\s{;'"])(transition|animation)(?:-duration|-timing-function)?\s*:\s*([^;}"']+)/g;
const HOVER_GATE = /@media\s*\(hover:\s*hover\)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g;

/** 스타일만 본다: .vue는 <style> 블록, .css는 전체(템플릿의 :hover 바인딩을 오인하지 않게). */
const styleOf = (file: string, src: string): string =>
  file.endsWith('.ts')
    ? ''
    : file.endsWith('.css')
      ? src
      : [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');

/** 명세 목록 표의 `검증` 칸: 적힌 테스트가 있어야 하고 `미검증` 줄 수는 래칫. */
const checkTable = (spec: string, errors: string[]): number => {
  const rows = spec
    .slice(spec.indexOf('## 목록'), spec.indexOf('## 공용 전환 이름'))
    .split('\n')
    .filter((l) => l.startsWith('|'));
  const col = (rows[0] ?? '').split('|').findIndex((c) => c.trim() === '검증');
  if (col < 0) errors.push('UI-006 목록에 검증 열이 없다');
  let unverified = 0;
  for (const row of rows.slice(2)) {
    const cells = row.split('|');
    const v = cells[col]?.trim() ?? '';
    const label = cells[1]?.trim();
    if (v === '미검증') unverified += 1;
    else if (!/`[a-z0-9_]+`/.test(v)) errors.push(`UI-006 '${label}': 검증 칸이 비었다`);
    for (const [, id] of v.matchAll(/`([a-z0-9_]+)`/g)) {
      if (!testText().includes(id ?? '')) errors.push(`UI-006 '${label}': 테스트 '${id}'가 없다`);
    }
  }
  return unverified;
};

type Counts = { rawDuration: number; spring: number; hoverUngated: number; unverified: number };
type Ctx = { spec: string; motionCss: string; errors: string[]; counts: Counts; where: Record<string, string[]> };

/** transition·animation 선언 하나를 검사한다. */
const checkDecl = (f: string, kind: string | undefined, value: string, { errors, counts, where }: Ctx): void => {
  const hit = (k: keyof Counts) => {
    counts[k] += 1;
    where[k] = [...(where[k] ?? []), f];
  };
  if (/^\s*all\b/.test(value)) errors.push(`${f}: transition: all 금지 — 속성을 적는다`);
  if (/\bease-in\b(?!-)/.test(value)) errors.push(`${f}: ease-in 금지 — --ease-out 또는 --ease-in-out`);
  const raw = value.match(/(?<![\w-])\d*\.?\d+m?s\b/g) ?? [];
  const loop = kind === 'animation' && /\binfinite\b/.test(value);
  if (!loop && raw.some((r) => !/^0m?s$/.test(r))) hit('rawDuration');
  if (/var\(--spring\)/.test(value)) hit('spring');
};

/** Transition 이름이 명세 목록과 motion.css에 모두 있는지 검사한다. */
const checkTransitions = (f: string, src: string, { spec, motionCss, errors }: Ctx): void => {
  for (const [, name] of src.matchAll(/<(?:Transition|TransitionGroup)\b[^>]*\bname="(v-[\w-]+)"/g)) {
    if (!spec.includes(`\`${name}\``)) errors.push(`${f}: 전환 '${name}'이 UI-006 목록에 없다`);
    if (!motionCss.includes(`.${name}-enter-active`)) errors.push(`${f}: 전환 '${name}'이 motion.css에 없다`);
  }
};

const checkFile = (f: string, ctx: Ctx): void => {
  const src = stripComments(read(f));
  const style = styleOf(f, src);
  for (const [, kind, value = ''] of style.matchAll(DECL)) checkDecl(f, kind, value, ctx);
  if (/:hover\b/.test(style.replace(HOVER_GATE, ''))) ctx.counts.hoverUngated += 1;
  checkTransitions(f, src, ctx);
};

export const motion: Rule = {
  name: 'motion',
  spec: 'UI-006',
  measure() {
    const ctx: Ctx = {
      spec: read(SPEC),
      motionCss: read(MOTION),
      errors: [],
      counts: { rawDuration: 0, spring: 0, hoverUngated: 0, unverified: 0 },
      where: {},
    };
    for (const f of sources({ under: ['apps/web/src/', 'packages/ui/src/'], ext: /\.(vue|css|ts)$/ }))
      checkFile(f, ctx);
    ctx.counts.unverified = checkTable(ctx.spec, ctx.errors);
    const tally = Object.entries(ctx.where).flatMap(([k, fs]) =>
      [...new Set(fs)].map((f) => `${k} ${f}×${fs.filter((g) => g === f).length}`),
    );
    return { errors: ctx.errors, counts: ctx.counts, notes: tally };
  },
};
