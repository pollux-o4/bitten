// UI-003: 앱 화면(web)은 디자인 시스템 부품과 semantic 토큰만 쓴다. 손으로 만든 버튼·유리·색은 정본(Storybook)과 어긋난다.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = import.meta.dirname;
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.vue') ? [join(dir, e.name)] : [],
  );
const vues = files(ROOT).map((f) => ({ file: relative(ROOT, f), src: readFileSync(f, 'utf8') }));
const style = (src: string) => src.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? '';
const template = (src: string) => src.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '';

const RULES: [string, (src: string) => RegExpMatchArray | null][] = [
  ['색 하드코딩(hex·rgb) 대신 semantic 토큰', (s) => style(s).match(/#[0-9a-f]{3,8}\b|rgba?\(/gi)],
  [
    '레이어 전용 토큰(--neu·--glass·--tile·--meter)은 ui 부품 안에서만',
    (s) => style(s).match(/var\(--(neu|glass|tile|meter)[\w-]*\)/g),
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
});
