// UI-003: 앱 화면(web)은 디자인 시스템 부품과 semantic 토큰만 쓴다. 손으로 만든 버튼·유리·색은 정본(Storybook)과 어긋난다.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = import.meta.dirname;
const REPO_ROOT = resolve(ROOT, '../../..');
const UI_ROOT = join(REPO_ROOT, 'packages/ui');
const TOKENS_DIR = join(UI_ROOT, 'src/tokens');

const collectFiles = (dir: string, exts: string[]): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules' || e.name.startsWith('.')
      ? []
      : e.isDirectory()
        ? collectFiles(join(dir, e.name), exts)
        : exts.some((ext) => e.name.endsWith(ext))
          ? [join(dir, e.name)]
          : [],
  );

const vues = collectFiles(ROOT, ['.vue']).map((f) => ({
  file: relative(ROOT, f).replaceAll('\\', '/'),
  src: readFileSync(f, 'utf8'),
}));
const style = (src: string) => src.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? '';
const template = (src: string) => src.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '';

const definedTokens = new Set(
  collectFiles(TOKENS_DIR, ['.css']).flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  ),
);

const styleSources = [...collectFiles(ROOT, ['.vue', '.css']), ...collectFiles(UI_ROOT, ['.vue', '.css'])].map((f) => {
  const raw = readFileSync(f, 'utf8');
  const css = (f.endsWith('.vue') ? style(raw) : raw).replace(/\/\*[\s\S]*?\*\//g, '');
  const localVars = new Set([...raw.matchAll(/['"]?(--[\w-]+)['"]?\s*:/g)].map((m) => m[1]));
  return { file: relative(REPO_ROOT, f).replaceAll('\\', '/'), css, localVars };
});

const RULES: [string, (src: string) => RegExpMatchArray | null][] = [
  ['색 하드코딩(hex·rgb) 대신 semantic 토큰', (s) => style(s).match(/#[0-9a-f]{3,8}\b|rgba?\(/gi)],
  [
    '표면 토큰(--control·--field·--raise·--inset·--glass·--tile·--meter)은 ui 부품 안에서만',
    (s) => style(s).match(/var\(--(control|field|raise|inset|glass|tile|meter)[\w-]*\)/g),
  ],
  ['backdrop-filter는 Surface 부품만', (s) => style(s).match(/backdrop-filter/g)],
  ['!important로 부품을 덮어쓰지 않는다', (s) => style(s).match(/!important/g)],
  ['손으로 만든 버튼·입력 대신 Control 부품', (s) => template(s).match(/<(button|input|select|textarea)\b/g)],
  ['스크롤 영역은 b-scroll-x·b-scroll-y로만', (s) => style(s).match(/overflow(-[xy])?\s*:\s*(auto|scroll)/g)],
  ['스타일 입힌 링크 대신 BPressButton href', (s) => template(s).match(/<a\b[^>]*class=/g)],
];

describe('UI-003 앱 화면은 디자인 시스템만 쓴다', () => {
  it.each(RULES)('ui_003: %s', (_, find) => {
    const bad = vues.flatMap(({ file, src }) => (find(src) ?? []).map((m) => `${file}: ${m}`));
    expect(bad).toEqual([]);
  });

  it('ui_003: var(--x)는 packages/ui/src/tokens/*.css에 정의된 토큰만 쓴다', () => {
    const ratchet = new Set([
      'packages/ui/src/control/BFileDrop.vue: --accent',
      'packages/ui/src/control/BImagePick.vue: --accent',
      'packages/ui/src/structure/BMeter.vue: --meter-h',
      'packages/ui/src/structure/BListRow.vue: --glyph',
      'packages/ui/src/structure/BListRow.vue: --glyph-gap',
    ]);
    const bad = styleSources.flatMap(({ file, css, localVars }) =>
      [...css.matchAll(/var\(\s*(--[\w-]+)/g)]
        .map((m) => m[1])
        .filter((tok) => !definedTokens.has(tok) && !localVars.has(tok))
        .map((tok) => `${file}: ${tok}`)
        .filter((entry) => !ratchet.has(entry)),
    );
    expect(bad).toEqual([]);
  });

  it('ui_003: font-size와 border-radius는 var(--…)만 허용한다(0·inherit·50%·calc(var) 제외)', () => {
    const ratchet = new Set([
      'packages/ui/src/control/BPinPad.vue: font-size: 1.25rem',
      'packages/ui/src/control/BToggle.vue: border-radius: 15px',
      'packages/ui/src/structure/BDisclosure.vue: border-radius: 6px',
      'packages/ui/src/structure/BDisclosure.vue: border-radius: 3px',
      'packages/ui/src/structure/BListRow.vue: border-radius: 10px',
      'packages/ui/src/surface/BHud.vue: border-radius: 16px',
      'packages/ui/src/surface/BHud.vue: font-size: 13px',
      'packages/ui/src/surface/BSheet.vue: border-radius: 3px',
    ]);
    const bad = styleSources.flatMap(({ file, css }) =>
      [...css.matchAll(/(?:^|[;{\s])(font-size|border-radius)\s*:\s*([^;}\n]+)/g)]
        .map((m) => ({ prop: m[1], val: (m[2] ?? '').trim() }))
        .filter(
          ({ prop, val }) =>
            val !== '0' &&
            val !== 'inherit' &&
            !val.startsWith('var(--') &&
            !(prop === 'border-radius' && (val === '50%' || val.startsWith('calc(var(--'))),
        )
        .map(({ prop, val }) => `${file}: ${prop}: ${val}`)
        .filter((entry) => !ratchet.has(entry)),
    );
    expect(bad).toEqual([]);
    // 래칫은 줄기만 한다: 고쳐진 항목이 남아 있으면 지운다.
    const all = new Set(
      styleSources.flatMap(({ file, css }) =>
        [...css.matchAll(/(?:^|[;{\s])(font-size|border-radius)\s*:\s*([^;}\n]+)/g)].map(
          (m) => `${file}: ${m[1]}: ${(m[2] ?? '').trim()}`,
        ),
      ),
    );
    expect([...ratchet].filter((e) => !all.has(e))).toEqual([]);
  });

  it('ui_003: 원(border-radius:50%)은 1:1이 고정된다 — aspect-ratio:1 또는 width·height, 또는 inset', () => {
    const bad = styleSources.flatMap(({ file, css }) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*border-radius:\s*50%[^{}]*)\}/g)]
        .filter(
          ([, , b = '']) =>
            !(
              /aspect-ratio:\s*1\b/.test(b) ||
              (/(^|;)\s*width:/.test(b) && /(^|;)\s*height:/.test(b)) ||
              /inset:/.test(b)
            ),
        )
        .map(([, sel = '']) => `${file}: ${sel.trim()}`),
    );
    expect(bad).toEqual([]);
  });
});
