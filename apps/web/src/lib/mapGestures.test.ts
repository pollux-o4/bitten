import { describe, expect, it, vi } from 'vitest';
import { type Grab, mapGestures } from './mapGestures';

function rig(grab?: Grab) {
  const cam = { size: { w: 400, h: 200 }, pan: vi.fn(), zoom: vi.fn() };
  const motion = { stop: vi.fn(), glide: vi.fn(), fling: vi.fn() };
  const tap = vi.fn();
  const g = mapGestures(cam, motion as never, (p) => ({ x: p.clientX, y: p.clientY }), {
    tap,
    grab: () => grab,
  });
  const target = { setPointerCapture: vi.fn() } as unknown as Element;
  const ev = (type: string, id: number, x: number, y: number, t = 0, pointerType = 'mouse', button = 0) =>
    ({
      button,
      preventDefault: vi.fn(),
      type,
      pointerId: id,
      clientX: x,
      clientY: y,
      timeStamp: t,
      pointerType,
      target,
      currentTarget: target,
    }) as never;
  return { cam, motion, tap, g, ev };
}

describe('wf_002 그래프 지도 손짓', () => {
  it('wf_002 거의 안 움직이고 떼면 탭, 끌면 화면 이동', () => {
    const r = rig();
    r.g.pointerdown(r.ev('pointerdown', 1, 10, 10));
    r.g.pointerup(r.ev('pointerup', 1, 12, 11));
    expect(r.tap).toHaveBeenCalledOnce();

    r.g.pointerdown(r.ev('pointerdown', 1, 10, 10));
    r.g.pointermove(r.ev('pointermove', 1, 40, 30));
    r.g.pointerup(r.ev('pointerup', 1, 40, 30));
    expect(r.cam.pan).toHaveBeenCalledWith(30, 20);
    expect(r.tap).toHaveBeenCalledOnce();
  });

  it('wf_002 잡을 수 있는 요소는 화면 대신 그 요소를 끈다', () => {
    const grab = { move: vi.fn(), end: vi.fn() };
    const r = rig(grab);
    r.g.pointerdown(r.ev('pointerdown', 1, 0, 0));
    r.g.pointermove(r.ev('pointermove', 1, 20, 0));
    r.g.pointerup(r.ev('pointerup', 1, 20, 0));
    expect(grab.move).toHaveBeenCalledWith({ x: 20, y: 0 }, expect.anything());
    expect(grab.end).toHaveBeenCalledOnce();
    expect(r.cam.pan).not.toHaveBeenCalled();
  });

  it('wf_003 휠(가운데) 단추로 끌면 잡을 수 있는 노드 위에서도 화면 이동, 떼도 탭이 아니다', () => {
    const grab = { move: vi.fn(), end: vi.fn() };
    const r = rig(grab);
    r.g.pointerdown(r.ev('pointerdown', 1, 0, 0, 0, 'mouse', 1));
    r.g.pointermove(r.ev('pointermove', 1, 20, 10, 0, 'mouse', 1));
    r.g.pointerup(r.ev('pointerup', 1, 20, 10, 0, 'mouse', 1));
    expect(grab.move).not.toHaveBeenCalled();
    expect(r.cam.pan).toHaveBeenCalledWith(20, 10);
    r.g.pointerdown(r.ev('pointerdown', 1, 0, 0, 0, 'mouse', 1));
    r.g.pointerup(r.ev('pointerup', 1, 0, 0, 0, 'mouse', 1));
    expect(r.tap).not.toHaveBeenCalled();
  });

  it('wf_002 두 손가락 벌리기는 확대, 터치로 튕기면 미끄러진다', () => {
    const r = rig();
    r.g.pointerdown(r.ev('pointerdown', 1, 0, 0));
    r.g.pointerdown(r.ev('pointerdown', 2, 100, 0));
    r.g.pointermove(r.ev('pointermove', 2, 200, 0));
    expect(r.cam.zoom).toHaveBeenCalledWith(0.5, { x: 100, y: 0 });
    r.g.pointerup(r.ev('pointerup', 2, 200, 0));
    r.g.pointerup(r.ev('pointerup', 1, 0, 0));

    r.g.pointerdown(r.ev('pointerdown', 3, 0, 0, 0, 'touch'));
    r.g.pointermove(r.ev('pointermove', 3, 80, 0, 10, 'touch'));
    r.g.pointerup(r.ev('pointerup', 3, 80, 0, 12, 'touch'));
    expect(r.motion.fling).toHaveBeenCalledOnce();
  });

  it('wf_002 휠은 이동, Ctrl+휠은 커서 기준 확대, 마우스 눈금은 풀어서', () => {
    const r = rig();
    const wheel = (o: object) =>
      ({ deltaX: 0, deltaY: 4, deltaMode: 0, clientX: 5, clientY: 5, preventDefault() {}, ...o }) as never;
    r.g.wheel(wheel({}));
    expect(r.cam.pan).toHaveBeenCalled();
    r.g.wheel(wheel({ ctrlKey: true }));
    expect(r.cam.zoom).toHaveBeenCalledWith(expect.any(Number), { x: 5, y: 5 });
    r.g.wheel(wheel({ deltaY: 100 }));
    expect(r.motion.glide).toHaveBeenCalled();
  });
});
