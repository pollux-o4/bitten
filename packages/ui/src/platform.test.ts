import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const motion = readFileSync(new URL('./tokens/motion.css', import.meta.url), 'utf8');
const platform = readFileSync(new URL('./tokens/platform.css', import.meta.url), 'utf8');
const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

describe('플랫폼 전역 규칙', () => {
  it('motion.css는 reduced-motion에서 모든 animation/transition을 0으로 만들고 무한 반복을 멈춘다', () => {
    expect(motion).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(motion).toMatch(/animation-duration:\s*0s\s*!important/);
    expect(motion).toMatch(/animation-iteration-count:\s*1\s*!important/);
    expect(motion).toMatch(/transition-duration:\s*0s\s*!important/);
  });

  it('platform.css는 safe-top, safe-bottom 유틸과 최소 터치 크기(--touch) 규칙을 제공한다', () => {
    expect(platform).toContain('.safe-top');
    expect(platform).toContain('env(safe-area-inset-top)');
    expect(platform).toContain('.safe-bottom');
    expect(platform).toContain('env(safe-area-inset-bottom)');
    expect(platform).toContain('var(--touch)');
  });

  it('styles.css는 tokens/platform.css를 import한다', () => {
    expect(styles).toContain('./tokens/platform.css');
  });
});
