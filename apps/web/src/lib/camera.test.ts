import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { type CameraOptions, useCamera } from './camera';

const big = { x: 0, y: 0, w: 4000, h: 2000 };
function camera(o: Partial<CameraOptions> = {}) {
  const c = useCamera(ref(big), {
    insets: () => ({ top: 0, right: 0, bottom: 0 }),
    minScale: { full: 1, least: 0.67 },
    start: () => undefined,
    onJump: () => {},
    ...o,
  });
  c.resize(400, 200);
  return c;
}
const middle = (c: ReturnType<typeof camera>) => {
  const v = c.visible();
  return [v.x + v.w / 2, v.y + v.h / 2];
};

describe('camera', () => {
  it('wf_002_들어갈_때는_100%_맞춤_단추는_전체', () => {
    const c = camera();
    expect(c.percent.value).toBe(100);
    c.fitAll();
    expect(c.percent.value).toBe(10);
  });
  it('wf_003_옮긴_뒤_칸_크기가_바뀌면_배율과_보던_가운데를_지킨다', () => {
    const c = camera();
    c.pan(-500, -300);
    const before = middle(c);
    c.resize(200, 160);
    expect(c.percent.value).toBe(100);
    expect(middle(c)).toEqual(before);
  });
  it('wf_003_손대지_않았으면_다시_맞추고_손댔으면_그대로', () => {
    let top = 0;
    const c = camera({ insets: () => ({ top, right: 0, bottom: 0 }) });
    top = 50;
    c.refit();
    expect(c.view.y).toBe(-50);
    c.pan(10, 0);
    top = 0;
    c.refit();
    expect(c.view.y).toBe(-50);
  });
  it('wf_002_이미_보이는_상자는_지도를_옮기지_않고_가려진_상자는_덮이지_않은_가운데로', () => {
    const c = camera({ insets: () => ({ top: 0, right: 200, bottom: 0 }) });
    const x = c.view.x;
    c.reveal({ x: 10, y: 10, w: 50, h: 50 });
    expect(c.view.x).toBe(x);
    c.reveal({ x: 300, y: 10, w: 50, h: 50 });
    expect(middle(c)).toEqual([325, 35]);
  });
  it('wf_002_한_번에_옮겨_가면_진행_중인_움직임을_끊는다', () => {
    const onJump = vi.fn();
    const c = camera({ onJump });
    onJump.mockClear();
    c.pan(1, 1);
    expect(onJump).not.toHaveBeenCalled();
    c.centerAt({ x: 0, y: 0 });
    expect(onJump).toHaveBeenCalledOnce();
  });
});
