import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { primitive, themes, toCss } from './tokens';

// WCAG 상대 휘도 대비. 값이 var(--p-x)면 primitive에서 푼다.
const hex = (v: string) => v.replace(/^var\(--p-(.+)\)$/, (_, n: keyof typeof primitive) => primitive[n]);
const lum = (v: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex(v).slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('tokens', () => {
  it('생성된 tokens.css가 원본(tokens.ts)과 일치한다', () => {
    const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
    expect(css, '`pnpm --filter @bitten/ui tokens`로 다시 생성하세요').toBe(toCss());
  });

  it.each(['light', 'dark'] as const)('%s: 본문·보조 글자가 바탕 위에서 4.5:1 이상(WCAG 1.4.3)', (t) => {
    const th = themes[t];
    expect(contrast(th.ink, th.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(th['ink-muted'], th.tile)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(th['tint-ink'], th.tile), '선택 상태 글자').toBeGreaterThanOrEqual(4.5);
    expect(contrast(th['on-tint'], th.tint), '강조 버튼 글자').toBeGreaterThanOrEqual(4.5);
    expect(contrast(th.danger, th.tile), '오류 문구').toBeGreaterThanOrEqual(4.5);
    expect(contrast(th.warning, th.tile), '주의 수치').toBeGreaterThanOrEqual(4.5);
    expect(contrast(th.success, th.tile), '진행 막대(비텍스트 1.4.11)').toBeGreaterThanOrEqual(3);
    expect(contrast(th.tint, th.tile), '토글·진행 링(비텍스트 1.4.11)').toBeGreaterThanOrEqual(3);
  });

  it('라이트·다크가 같은 토큰 키 집합을 가진다', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort());
  });
});
