// UI-003: 스크롤바 때문에 화면 폭이 흔들리지 않는다(문서 기본값이 보장).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./base.css', import.meta.url), 'utf8');

describe('UI-003 스크롤 안정', () => {
  it('ui_003_gutter: 세로 스크롤바 자리를 항상 비워 둔다', () => {
    expect(css).toMatch(/html\s*{[^}]*scrollbar-gutter:\s*stable/);
  });
  it('ui_003_scroll_x: 가로 스크롤 원본은 막대를 숨기고 넘침 전파를 막는다', () => {
    expect(css).toMatch(/\.b-scroll-x\s*{[^}]*scrollbar-width:\s*none[^}]*}/);
    expect(css).toMatch(/\.b-scroll-x\s*{[^}]*overscroll-behavior-x:\s*contain/);
  });
});
