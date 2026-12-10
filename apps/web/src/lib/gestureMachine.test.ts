import { describe, expect, it } from 'vitest';
import { type GestureEvent, type GestureState, IDLE, LONG_PRESS_MS, pinchStep, step } from './gestureMachine';

const touch = (id: number, x = 0, y = 0) => ({ id, type: 'touch', x, y });
const mouse = (x = 0, y = 0) => ({ id: 1, type: 'mouse', x, y });
const down = (p: ReturnType<typeof touch>, idx: number | null = 0, selecting = false, t = 0): GestureEvent => ({
  type: 'down',
  p,
  button: 0,
  idx,
  selecting,
  t,
});
const run = (events: GestureEvent[], s: GestureState = IDLE) =>
  events.reduce<{ s: GestureState; fx: string[] }>(
    (acc, e) => {
      const [n, fx] = step(acc.s, e);
      return { s: n, fx: [...acc.fx, ...fx.map((f) => f.type)] };
    },
    { s, fx: [] },
  );

describe('GAL 제스처 상태 기계', () => {
  it('gal_gesture_길게_누르면_고르기와_끌기가_시작된다', () => {
    const r = run([down(touch(1)), { type: 'timer', t: LONG_PRESS_MS }]);
    expect(r.s.kind).toBe('drag');
    expect(r.fx).toEqual(['dragStart', 'longPress', 'capture']);
  });
  it('gal_gesture_짧게_누르거나_움직이면_길게_누르기가_아니다', () => {
    expect(run([down(touch(1)), { type: 'timer', t: 100 }]).s.kind).toBe('press');
    expect(
      run([down(touch(1)), { type: 'move', p: touch(1, 0, 30), idx: 0 }, { type: 'timer', t: LONG_PRESS_MS }]).fx,
    ).toEqual([]);
  });
  it('gal_gesture_고르는_중_손가락은_가로로만_끌기_세로는_스크롤', () => {
    expect(run([down(touch(1), 0, true), { type: 'move', p: touch(1, 30, 2), idx: 1 }]).s.kind).toBe('drag');
    expect(run([down(touch(1), 0, true), { type: 'move', p: touch(1, 2, 30), idx: 3 }]).s.kind).toBe('idle');
    expect(run([down(mouse(), 0, true), { type: 'move', p: mouse(2, 30), idx: 3 }]).s.kind).toBe('drag');
  });
  it('gal_gesture_끌기는_칸이_바뀔_때만_알리고_끝나면_click을_삼킨다', () => {
    const r = run([
      down(touch(1), 0, true),
      { type: 'move', p: touch(1, 30, 0), idx: 1 },
      { type: 'move', p: touch(1, 35, 0), idx: 1 },
      { type: 'move', p: touch(1, 60, 0), idx: 2 },
      { type: 'up', id: 1, t: 10 },
    ]);
    expect(r.fx).toEqual(['capture', 'dragStart', 'dragOver', 'dragOver', 'dragEnd', 'swallowClicks']);
    expect(r.s.kind).toBe('idle');
  });
  it('gal_gesture_다른_포인터의_움직임과_놓기는_무시', () => {
    const r = run([down(touch(1), 0, true), { type: 'move', p: touch(9, 90, 0), idx: 4 }, { type: 'up', id: 9, t: 0 }]);
    expect(r.s.kind).toBe('press');
  });
  it('gal_gesture_두_번째_손가락은_끌기를_끝내고_핀치로', () => {
    const r = run([down(touch(1), 0, false), { type: 'timer', t: LONG_PRESS_MS }, down(touch(2, 100, 0), 1)]);
    expect(r.s.kind).toBe('pinch');
    expect(r.fx).toContain('dragEnd');
  });
  it('gal_gesture_핀치_벌리면_한_단계씩_크게', () => {
    const r = run([
      down(touch(1, 0, 0)),
      down(touch(2, 100, 0)),
      { type: 'move', p: touch(2, 140, 0), idx: null },
      { type: 'move', p: touch(2, 150, 0), idx: null },
    ]);
    expect(r.fx).toEqual(['density']);
  });
  it('gal_gesture_세_번째_손가락과_오른쪽_버튼은_무시', () => {
    const r = run([down(touch(1, 0, 0)), down(touch(2, 100, 0)), down(touch(3, 50, 50))]);
    expect(r.s.kind).toBe('pinch');
    expect(step(IDLE, { type: 'down', p: mouse(), button: 2, idx: 0, selecting: false, t: 0 })[0].kind).toBe('idle');
  });
  it('gal_gesture_칸_밖에서_누르면_시작하지_않는다', () => {
    expect(run([down(touch(1), null)]).s.kind).toBe('idle');
  });
  it('gal_gesture_핀치_비율_경계', () => {
    expect(pinchStep(1.4)).toBe(-1);
    expect(pinchStep(0.6)).toBe(1);
    expect(pinchStep(1.05)).toBe(0);
    expect(pinchStep(0)).toBe(0);
    expect(pinchStep(Number.NaN)).toBe(0);
  });
});
