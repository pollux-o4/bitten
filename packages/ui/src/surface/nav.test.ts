import { describe, expect, it } from 'vitest';
import { navMode, stepIndex } from './nav';

describe('UI-009 주요 화면 이동', () => {
  it('ui_009_nav_mode: 폭이 배치를, 접힘이 사이드바 모양을 정한다', () => {
    expect(navMode(false, true)).toBe('bar');
    expect(navMode(true, false)).toBe('side');
    expect(navMode(true, true)).toBe('rail');
  });
  it('ui_009_nav_step: 방향키 이동은 끝에서 처음으로 돈다', () => {
    expect(stepIndex(0, -1, 4)).toBe(3);
    expect(stepIndex(3, 1, 4)).toBe(0);
    expect(stepIndex(1, 1, 0)).toBe(-1);
  });
});
