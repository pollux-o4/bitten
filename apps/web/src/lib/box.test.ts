import { describe, expect, it } from 'vitest';
import { type Box, boundsOf, clipTo, holds, svgRect } from './box';

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

describe('box', () => {
  it('wf_002_모든_상자를_담는_상자와_여백_비면_기본', () => {
    expect(boundsOf([box(0, 0, 10, 10), box(20, -5, 5, 5)], 1)).toEqual(box(-1, -6, 27, 17));
    expect(boundsOf([])).toEqual(box(0, 0, 1, 1));
  });
  it('wf_003_밖으로_나간_상자는_안으로_자르고_겹치지_않으면_변에_붙는다', () => {
    const area = box(0, 0, 100, 100);
    expect(clipTo(box(-10, 20, 30, 200), area)).toEqual(box(0, 20, 20, 80));
    expect(clipTo(box(150, 10, 20, 20), area)).toEqual(box(100, 10, 0, 20));
  });
  it('wf_002_다_들어_있을_때만_담긴_것', () => {
    expect(holds(box(0, 0, 10, 10), box(0, 0, 10, 10))).toBe(true);
    expect(holds(box(0, 0, 10, 10), box(1, 1, 10, 5))).toBe(false);
  });
  it('wf_003_그리는_상자는_SVG_너비_높이를_낸다', () => {
    expect(svgRect(box(1, 2, 3, 4))).toEqual({ x: 1, y: 2, width: 3, height: 4 });
  });
});
