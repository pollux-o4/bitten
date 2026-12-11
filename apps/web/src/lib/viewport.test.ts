import { describe, expect, it } from 'vitest';
import { entryUnit, fitView, frameAt, freeArea, type Insets, isWheelNotch, seenIn, wheelPan, zoomAt } from './viewport';

const size = (w: number, h: number) => ({ w, h });
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const inset = (i: Partial<Insets> = {}): Insets => ({ top: 0, right: 0, bottom: 0, ...i });
const fit = (b: ReturnType<typeof box>, s: ReturnType<typeof size>, i = inset(), o = {}) =>
  fitView(b, s, freeArea(s, i), o);

describe('viewport', () => {
  it('wf_002_화면_비율에_맞춰_가운데로_넓힌다', () => {
    expect(fit(box(0, 0, 100, 10), size(100, 50))).toEqual(box(0, -20, 100, 50));
    expect(fit(box(0, 0, 10, 100), size(200, 100))).toEqual(box(-95, 0, 200, 100));
  });
  it('wf_002_들어갈_때_100%_첫_노드가_넘치면_67%까지만_줄인다', () => {
    const scale = { full: 1, least: 0.67 };
    expect(entryUnit(300, 400, scale)).toBe(1);
    expect(entryUnit(500, 400, scale)).toBeCloseTo(1.325);
    expect(entryUnit(2000, 400, scale)).toBeCloseTo(1 / 0.67);
  });
  it('wf_002_고정점_확대는_그_점을_지키고_너비를_묶는다', () => {
    const v = zoomAt({ x: 0, y: 0, w: 100, h: 50 }, 0.5, 50, 25, 10, 1000);
    expect(v).toEqual({ x: 25, y: 12.5, w: 50, h: 25 });
    expect(zoomAt(v, 0.01, 0, 0, 10, 1000).w).toBe(10);
  });
  it('wf_003_덮인_띠를_비우고_남은_자리에_맞춘다', () => {
    const s = size(100, 100);
    expect(fit(box(0, 0, 100, 80), s, inset({ top: 20 }))).toEqual(box(0, -20, 100, 100));
    expect(fit(box(0, 0, 100, 100), size(200, 100), inset({ right: 100 }))).toEqual(box(0, 0, 200, 100));
    expect(fit(box(0, 0, 100, 60), s, inset({ top: 10, bottom: 30 }))).toEqual(box(0, -10, 100, 100));
  });
  it('wf_002_덮는_면이_아무리_커도_빈_자리는_남는다', () => {
    const all = freeArea(size(100, 100), inset({ top: 999, right: 999, bottom: 999 }));
    expect(all.w).toBe(50);
    expect(all.h).toBeGreaterThanOrEqual(1);
  });
  it('wf_002_큰_그래프는_100%에서_멈추고_시작(왼쪽)에_붙는다', () => {
    const s = size(200, 100);
    expect(fit(box(0, 0, 1000, 50), s, inset(), { maxUnit: 1 })).toEqual(box(0, -25, 200, 100));
    expect(fit(box(0, 0, 50, 50), s, inset(), { maxUnit: 1 }).w).toBeLessThan(200);
  });
  it('wf_002_다_담지_못하면_먼저_보일_상자에서_시작하고_그래프_밖으로_나가지_않는다', () => {
    const at = (x: number, w = 100) =>
      fit(box(0, 0, 1000, 50), size(200, 100), inset(), { maxUnit: 1, start: box(x, 0, w, 50) }).x;
    expect(at(500)).toBe(450);
    expect(at(0)).toBe(0);
    expect(at(900)).toBe(800);
    // 창보다 긴 상자는 가운데가 아니라 시작부터.
    expect(at(300, 400)).toBe(300);
  });
  it('wf_003_점을_빈_자리_가운데에_두면_거기_보이는_상자의_가운데가_그_점이다', () => {
    const s = size(300, 200);
    const area = freeArea(s, inset({ top: 40, right: 100, bottom: 20 }));
    const seen = seenIn(frameAt({ x: 7, y: 9 }, 2, s, area), 2, area);
    expect([seen.x + seen.w / 2, seen.y + seen.h / 2]).toEqual([7, 9]);
  });
  it('wf_002_휠은_위아래_shift_휠은_좌우_줄단위는_px로', () => {
    const w = (deltaX: number, deltaY: number, shiftKey = false, deltaMode = 0) => ({
      deltaX,
      deltaY,
      shiftKey,
      deltaMode,
    });
    expect(wheelPan(w(0, 100), 800)).toEqual({ dx: 0, dy: 100 });
    expect(wheelPan(w(0, 100, true), 800)).toEqual({ dx: 100, dy: 0 });
    expect(wheelPan(w(100, 0, true), 800)).toEqual({ dx: 100, dy: 0 });
    expect(wheelPan(w(0, 3, false, 1), 800)).toEqual({ dx: 0, dy: 48 });
    expect(wheelPan(w(0, 1, false, 2), 800)).toEqual({ dx: 0, dy: 800 });
  });
  it('wf_002_마우스_휠_눈금과_트랙패드_구분', () => {
    expect(isWheelNotch({ deltaX: 0, deltaY: 100, deltaMode: 0 })).toBe(true);
    expect(isWheelNotch({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(true);
    expect(isWheelNotch({ deltaX: 0, deltaY: 4.5, deltaMode: 0 })).toBe(false);
    expect(isWheelNotch({ deltaX: 12, deltaY: 30, deltaMode: 0 })).toBe(false);
  });
});
