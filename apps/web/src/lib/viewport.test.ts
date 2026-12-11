import { describe, expect, it } from 'vitest';
import { boundsOf, fitBox, fitInset, isWheelNotch, resizeKeep, wheelPan, zoomAt } from './viewport';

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
  it('wf_003_위쪽_도구_막대만큼_비우고_화면_비율은_그대로', () => {
    // 화면 100×100, 위 20px 비움 → 내용은 100×80 칸에 맞고(단위 1), 보기 상자는 위로 20 늘어난다.
    const v = fitInset({ x: 0, y: 0, w: 100, h: 80 }, 100, 100, 20);
    expect(v).toEqual({ x: 0, y: -20, w: 100, h: 100 });
    const short = fitInset({ x: 0, y: 0, w: 100, h: 80 }, 100, 30, 20);
    expect(short.h / short.w).toBeCloseTo(0.3);
  });
  it('wf_003_오른쪽_떠_있는_패널만큼_비우고_왼쪽_영역에_맞춘다', () => {
    // 화면 200×100, 오른쪽 100px 비움 → 내용 100×100은 왼쪽 100×100 칸에 단위 1로 맞고, 보기 상자는 오른쪽으로 100 늘어난다.
    const v = fitInset({ x: 0, y: 0, w: 100, h: 100 }, 200, 100, 0, 100);
    expect(v).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it('wf_002_아래_탭_바만큼_비우고_위아래_가운데는_보이는_칸_기준', () => {
    // 화면 100×100, 위 10px·아래 30px 비움 → 내용 100×60은 가운데 100×60 칸에 단위 1로 맞고, 보기 상자는 위로 10 늘어난다.
    const v = fitInset({ x: 0, y: 0, w: 100, h: 60 }, 100, 100, 10, 0, 30);
    expect(v).toEqual({ x: 0, y: -10, w: 100, h: 100 });
  });
  it('wf_002_큰_그래프는_100%에서_멈추고_시작(왼쪽)에_붙는다', () => {
    const v = fitInset({ x: 0, y: 0, w: 1000, h: 50 }, 200, 100, 0, 0, 0, 1);
    expect(v).toEqual({ x: 0, y: -25, w: 200, h: 100 });
    const small = fitInset({ x: 0, y: 0, w: 50, h: 50 }, 200, 100, 0, 0, 0, 1);
    expect(small.w).toBeLessThan(200);
  });
  it('wf_002_다_담지_못하면_먼저_보일_상자에서_시작하고_그래프_밖으로_나가지_않는다', () => {
    const at = (x: number, w = 100) =>
      fitInset({ x: 0, y: 0, w: 1000, h: 50 }, 200, 100, 0, 0, 0, 1, { x, y: 0, w, h: 50 }).x;
    expect(at(500)).toBe(450);
    expect(at(0)).toBe(0);
    expect(at(900)).toBe(800);
    // 창보다 긴 상자는 가운데가 아니라 시작부터.
    expect(at(300, 400)).toBe(300);
  });

  it('wf_003_칸_크기가_바뀌어도_배율과_보던_가운데를_지킨다', () => {
    const v = resizeKeep({ x: 0, y: 0, w: 200, h: 100 }, 200, 100, 80);
    expect(v).toEqual({ x: 50, y: 10, w: 100, h: 80 });
    expect(v.w / 100).toBe(200 / 200);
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
