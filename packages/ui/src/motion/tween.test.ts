// UI-004: 수치 전환 곡선·숫자 분리.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { bezier, splitNumber, useTween } from './tween';

/** 프레임·시계를 손으로 돌린다(백그라운드 탭 스로틀과 무관하게 검증). */
function fakeFrames(durMs: string) {
  let now = 0;
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => durMs }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => queue.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => queue.splice(0));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  return (ms: number) => {
    now += ms;
    for (const f of queue.splice(0)) f(now);
  };
}
const tweenOf = (src: () => number) => {
  const r = effectScope().run(() => useTween(src));
  if (!r) throw new Error('scope');
  return r;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('UI-004 수치 전환', () => {
  it('ui_004_bezier: 양 끝은 0·1, 선형 곡선은 항등, 감속 곡선은 앞쪽이 빠르다', () => {
    const lin = bezier(0, 0, 1, 1);
    for (const t of [0, 0.25, 0.5, 1]) expect(lin(t)).toBeCloseTo(t, 3);
    const out = bezier(0.32, 0.72, 0, 1);
    expect(out(0)).toBe(0);
    expect(out(1)).toBe(1);
    expect(out(0.3)).toBeGreaterThan(0.6);
  });
  it('ui_004_split: 소수 자리를 지키고, 숫자가 아니면 그대로 둔다', () => {
    expect(splitNumber('18.4')).toEqual({ n: 18.4, decimals: 1, rest: '' });
    expect(splitNumber(3)).toEqual({ n: 3, decimals: 0, rest: '' });
    expect(splitNumber('켜짐')).toBeNull();
  });

  it('ui_004_tween: 첫 값은 바로, 바뀌면 중간값을 거쳐 목표에서 멈춘다', async () => {
    const tick = fakeFrames('420ms');
    const src = ref(10);
    const shown = tweenOf(() => src.value);
    expect(shown.value).toBe(10);
    src.value = 20;
    await nextTick();
    tick(0);
    tick(100);
    expect(shown.value).toBeGreaterThan(10);
    expect(shown.value).toBeLessThan(20);
    tick(400);
    expect(shown.value).toBe(20);
  });
  it('ui_004_enter: enter면 처음에도 0에서 목표까지 차오른다', () => {
    const tick = fakeFrames('420ms');
    const r = effectScope().run(() => useTween(() => 8, { enter: true }));
    expect(r?.value).toBe(0);
    tick(0);
    tick(500);
    expect(r?.value).toBe(8);
  });
  it('ui_004_reduced: 움직임 줄이기면 길이가 있어도 즉시 바뀐다', async () => {
    fakeFrames('420ms');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const src = ref(1);
    const shown = tweenOf(() => src.value);
    src.value = 5;
    await nextTick();
    expect(shown.value).toBe(5);
  });
});
