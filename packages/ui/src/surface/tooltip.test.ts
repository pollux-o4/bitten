import { describe, expect, it } from 'vitest';
import { needsTip } from './tooltip';

describe('ui_006_tooltip', () => {
  it('ui_006_tooltip_only_when_useful: 글이 다 보이면 띄우지 않는다', () => {
    const el = (tip: string, textContent: string, scrollWidth: number) =>
      needsTip({ dataset: { tip }, textContent, scrollWidth, clientWidth: 100 });
    expect(el('이름', '이름', 100)).toBe(false);
    expect(el('이름', '이름', 160)).toBe(true);
    expect(el('홈', '', 40)).toBe(true);
  });
});
