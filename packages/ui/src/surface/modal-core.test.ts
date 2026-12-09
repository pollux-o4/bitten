import { describe, expect, it } from 'vitest';
import { createModalStack, wrapFocus } from './modal-core';

describe('modal-core', () => {
  it('only the top modal gets keys and closing a lower one keeps order', () => {
    const s = createModalStack<string>();
    const offViewer = s.push('viewer');
    const offSheet = s.push('sheet');
    expect(s.top()).toBe('sheet');
    offViewer();
    expect(s.top()).toBe('sheet');
    offSheet();
    expect(s.size).toBe(0);
  });
  it('wraps focus at both ends and leaves the middle to the browser', () => {
    expect(wrapFocus(2, 3, false)).toBe(0);
    expect(wrapFocus(0, 3, true)).toBe(2);
    expect(wrapFocus(1, 3, false)).toBeUndefined();
    expect(wrapFocus(-1, 3, false)).toBe(0);
    expect(wrapFocus(-1, 0, false)).toBeUndefined();
  });
});
