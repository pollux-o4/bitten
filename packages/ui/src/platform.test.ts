import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const platform = readFileSync(new URL('./tokens/platform.css', import.meta.url), 'utf8');
const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

describe('플랫폼 전역 규칙', () => {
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
