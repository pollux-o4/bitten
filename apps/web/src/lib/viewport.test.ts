import { describe, expect, it } from 'vitest';
import { boundsOf, fitBox, zoomAt } from './viewport';

describe('viewport', () => {
  it('wf_002_모든_상자를_담는_상자와_여백_비면_기본', () => {
    expect(
      boundsOf(
        [
          { x: 0, y: 0, w: 10, h: 10 },
          { x: 20, y: -5, w: 5, h: 5 },
        ],
        1,
      ),
    ).toEqual({ x: -1, y: -6, w: 27, h: 17 });
    expect(boundsOf([])).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
  it('wf_002_화면_비율에_맞춰_가운데로_넓힌다', () => {
    expect(fitBox({ x: 0, y: 0, w: 100, h: 10 }, 0.5)).toEqual({ x: 0, y: -20, w: 100, h: 50 });
    expect(fitBox({ x: 0, y: 0, w: 10, h: 100 }, 0.5)).toEqual({ x: -95, y: 0, w: 200, h: 100 });
  });
  it('wf_002_고정점_확대는_그_점을_지키고_너비를_묶는다', () => {
    const v = zoomAt({ x: 0, y: 0, w: 100, h: 50 }, 0.5, 50, 25, 10, 1000);
    expect(v).toEqual({ x: 25, y: 12.5, w: 50, h: 25 });
    expect(zoomAt(v, 0.01, 0, 0, 10, 1000).w).toBe(10);
  });
});
