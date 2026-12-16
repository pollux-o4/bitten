// UI-003: 스크롤 막대가 화면에 자리·흔들림을 만들지 않는다(문서 기본값이 유일한 원본).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./base.css', import.meta.url), 'utf8');
const root = new URL('../../../../', import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules' || e.name.startsWith('.')
      ? []
      : e.isDirectory()
        ? files(join(dir, e.name))
        : /\.(vue|css)$/.test(e.name)
          ? [join(dir, e.name)]
          : [],
  );

describe('UI-003 스크롤 막대 없음', () => {
  it('ui_003_no_scrollbar: 모든 요소의 막대를 숨기고 막대 자리를 두지 않는다', () => {
    expect(css).toMatch(/\*,\s*\*::before,\s*\*::after\s*{[^}]*scrollbar-width:\s*none/);
    expect(css).toMatch(/\*::-webkit-scrollbar\s*{[^}]*display:\s*none/);
    expect(css).not.toMatch(/scrollbar-gutter/);
  });
  it('ui_003_scrollbar_ssot: 컴포넌트는 막대 모양·자리를 따로 정하지 않는다', () => {
    const base = new URL('./base.css', import.meta.url).pathname;
    const bad = [join(root, 'packages/ui/src'), join(root, 'apps/web/src')]
      .flatMap(files)
      .filter((f) => f !== base && /scrollbar-(width|gutter|color)|::-webkit-scrollbar/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('ui_003_scroll_x: 가로 스크롤 원본은 넘침 전파를 막는다', () => {
    expect(css).toMatch(/\.b-scroll-x\s*{[^}]*overscroll-behavior-x:\s*contain/);
  });
});
