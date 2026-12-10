import { describe, expect, it } from 'vitest';
import { popoverSpot } from './popover-spot';
import { needsTip } from './tooltip';

const view = { width: 1200, height: 800 };
describe('ui_006_popover', () => {
  it('ui_006_popover_below: 자리가 있으면 버튼 아래에서 자란다', () => {
    const s = popoverSpot({ top: 100, bottom: 140, right: 1000 }, { width: 420, height: 300 }, view);
    expect(s).toMatchObject({ '--top': '148px', '--right': '200px', '--origin': 'top right' });
  });
  it('ui_006_popover_flip: 아래가 모자라면 위로 뒤집는다', () => {
    const s = popoverSpot({ top: 700, bottom: 740, right: 1000 }, { width: 420, height: 300 }, view);
    expect(s).toMatchObject({ '--top': 'auto', '--bottom': '108px', '--origin': 'bottom right' });
  });
  it('ui_006_popover_inside: 왼쪽 버튼이어도 화면 안에 머문다', () => {
    const s = popoverSpot({ top: 100, bottom: 140, right: 60 }, { width: 420, height: 300 }, view);
    expect(s['--right']).toBe('764px');
  });
  it('ui_006_tooltip_only_when_useful: 글이 다 보이면 띄우지 않는다', () => {
    const el = (tip: string, textContent: string, scrollWidth: number) =>
      needsTip({ dataset: { tip }, textContent, scrollWidth, clientWidth: 100 });
    expect(el('이름', '이름', 100)).toBe(false);
    expect(el('이름', '이름', 160)).toBe(true);
    expect(el('홈', '', 40)).toBe(true);
  });
});
