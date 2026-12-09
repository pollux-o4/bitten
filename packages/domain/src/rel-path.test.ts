import { describe, expect, it } from 'vitest';
import { isSafeRelativePath } from './rel-path.ts';

describe('상대 경로 검사', () => {
  it('wf_002_safe_relative_path', () => {
    for (const ok of ['a.json', 'sub/a.png', 'comfyui_official/x y.json']) expect(isSafeRelativePath(ok)).toBe(true);
    for (const bad of ['', '/etc/passwd', '../x', 'a/../b', 'a//b', 'a\\b', './a', 'a\0'])
      expect(isSafeRelativePath(bad)).toBe(false);
  });
});
