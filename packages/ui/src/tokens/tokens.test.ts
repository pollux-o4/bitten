import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themes, toCss } from './tokens';

describe('tokens', () => {
  it('생성된 tokens.css가 원본(tokens.ts)과 일치한다', () => {
    const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
    expect(css, '`pnpm --filter @bitten/ui tokens`로 다시 생성하세요').toBe(toCss());
  });

  it('라이트·다크가 같은 토큰 키 집합을 가진다', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort());
  });
});
