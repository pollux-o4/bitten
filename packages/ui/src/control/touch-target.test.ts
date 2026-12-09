import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** DESIGN.md 공통 규칙: 누르는 대상은 --touch(44px) 이상. 보이는 모양이 작으면 안쪽 요소로 그리고 버튼 자체는 줄이지 않는다. */
const TOUCH_PX = 44;
const root = join(__dirname, '..');
const vueFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? vueFiles(join(dir, e.name)) : e.name.endsWith('.vue') ? [join(dir, e.name)] : [],
  );

/** 템플릿에서 <button>에 붙은 class 이름. */
const buttonClasses = (src: string): string[] =>
  [...src.matchAll(/<button\b[^>]*?\bclass="([^"]+)"/g)].flatMap((m) => (m[1] as string).split(/\s+/));

/** 버튼을 가리키는 규칙(마지막 선택자가 button 또는 버튼 class, 가상 요소 제외)의 44px 미만 높이·너비. */
const undersized = (src: string): string[] => {
  const css = src.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? '';
  const classes = buttonClasses(src);
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].flatMap((rule) => {
    const selectors = (rule[1] as string).split(',').map((s) => s.trim().split(/\s+/).at(-1) ?? '');
    const targetsButton = selectors.some(
      (s) => !s.includes('::') && (/^button\b/.test(s) || classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(s))),
    );
    if (!targetsButton) return [];
    return [...(rule[2] as string).matchAll(/(?:^|;)\s*((?:min-)?(?:height|width)):\s*(\d+)px/g)]
      .filter((d) => Number(d[2]) < TOUCH_PX)
      .map((d) => `${(rule[1] as string).trim()} ${d[1]}:${d[2]}px`);
  });
};

describe('touch target', () => {
  it('ui_touch_001 버튼의 높이·너비는 44px 미만으로 줄이지 않는다', () => {
    const found = vueFiles(root).flatMap((f) =>
      undersized(readFileSync(f, 'utf8')).map((v) => `${f.slice(root.length + 1)}: ${v}`),
    );
    expect(found).toEqual([]);
  });
});
