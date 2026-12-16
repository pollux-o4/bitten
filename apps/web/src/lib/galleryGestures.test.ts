import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { useGalleryGestures } from './galleryGestures';
import { LONG_PRESS_MS } from './gestureMachine';

// node 환경: 칸 찾기(elementFromPoint)와 브라우저 전역만 최소로 흉내 낸다.
let cellAt: (x: number) => string | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  cellAt = (x) => String(Math.floor(x / 100));
  vi.stubGlobal('document', {
    elementFromPoint: (x: number) => ({
      closest: () => {
        const idx = cellAt(x);
        return idx === undefined ? null : { dataset: { idx } };
      },
    }),
  });
  vi.stubGlobal('navigator', { vibrate: vi.fn() });
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('scrollBy', vi.fn());
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup(selecting = false) {
  const h = { selecting: ref(selecting), longPress: vi.fn(), dragStart: vi.fn(), dragOver: vi.fn(), density: vi.fn() };
  const scope = effectScope();
  const g = scope.run(() => useGalleryGestures(ref(undefined), h));
  if (!g) throw new Error('scope inactive');
  return { h, g, scope };
}
const pe = (o: Partial<PointerEvent> & { clientX: number }) =>
  ({ pointerId: 1, pointerType: 'mouse', button: 0, clientY: 300, timeStamp: 0, target: null, ...o }) as PointerEvent;

describe('GAL 갤러리 제스처 연결', () => {
  it('gal_gesture_길게_누르고_끌면_칸을_넘으며_고른다', () => {
    const { h, g } = setup();
    g.handlers.pointerdown(pe({ clientX: 50, timeStamp: performance.now() }));
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(h.longPress).toHaveBeenCalledWith(0);
    expect(h.dragStart).toHaveBeenCalledWith(0);
    g.handlers.pointermove(pe({ clientX: 250 }));
    expect(h.dragOver).toHaveBeenCalledWith(0, 2);
    g.handlers.pointerup(pe({ clientX: 250 }));
    expect(g.swallowClick()).toBe(true);
  });

  it('gal_gesture_칸이_아닌_곳이나_오른쪽_버튼은_누르기로_치지_않는다', () => {
    const { h, g } = setup();
    cellAt = () => undefined;
    g.handlers.pointerdown(pe({ clientX: 50 }));
    cellAt = () => '';
    g.handlers.pointerdown(pe({ clientX: 50 }));
    cellAt = (x) => String(Math.floor(x / 100));
    g.handlers.pointerdown(pe({ clientX: 50, button: 2 }));
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(h.longPress).not.toHaveBeenCalled();
    expect(g.swallowClick()).toBe(false);
  });

  it('gal_gesture_ctrl_휠은_누적이_한_칸을_넘을_때만_밀도를_바꾼다', () => {
    const { h, g } = setup();
    const w = (deltaY: number, ctrlKey = true) =>
      g.onWheel({ deltaY, ctrlKey, preventDefault: vi.fn() } as unknown as WheelEvent);
    w(100, false);
    w(30);
    expect(h.density).not.toHaveBeenCalled();
    w(30);
    expect(h.density).toHaveBeenLastCalledWith(1);
    w(-40);
    vi.advanceTimersByTime(250); // 멈추면 누적이 비워진다
    w(-40);
    expect(h.density).toHaveBeenCalledTimes(1);
    w(-40);
    expect(h.density).toHaveBeenLastCalledWith(-1);
  });

  it('gal_gesture_터치_메뉴는_막고_마우스_우클릭은_둔다', () => {
    const { g, scope } = setup();
    const menu = (pointerType: string) => {
      const e = { pointerType, preventDefault: vi.fn() };
      g.handlers.contextmenu(e as unknown as MouseEvent);
      return e.preventDefault.mock.calls.length;
    };
    expect(menu('mouse')).toBe(0);
    expect(menu('touch')).toBe(1);
    g.handlers.pointercancel(pe({ clientX: 0 }));
    scope.stop();
  });
});
