import { describe, expect, it } from 'vitest';
import { dragOffset, shouldClose } from './sheet-drag';

describe('ui_006_sheet_drag', () => {
  it('ui_006_sheet_follows_finger: 아래로 1:1, 위로는 버틴다', () => {
    expect(dragOffset(80)).toBe(80);
    expect(dragOffset(-100)).toBe(-15);
  });
  it('ui_006_sheet_close: 빠른 튕김·먼 거리는 닫고, 되올리면 남는다', () => {
    expect(shouldClose(20, 0.8, 600)).toBe(true);
    expect(shouldClose(300, 0, 600)).toBe(true);
    expect(shouldClose(300, -0.8, 600)).toBe(false);
    expect(shouldClose(100, 0.1, 600)).toBe(false);
  });
});
