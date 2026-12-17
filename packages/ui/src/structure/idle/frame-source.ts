/**
 * 공유 프레임 원천(관찰자): 구독자가 몇이든 프레임마다 값을 한 번 계산해 모두에게 같은 값을 준다.
 * 구독자가 생기면 루프를 시작하고 모두 떠나면 멈춘다.
 */
export type FrameClock = { request: (cb: (ms: number) => void) => number; cancel: (h: number) => void };

const browserClock: FrameClock = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (h) => cancelAnimationFrame(h),
};

export const createFrameSource = <T>(compute: (ms: number) => T, clock: FrameClock = browserClock) => {
  const subs = new Set<(v: T) => void>();
  let handle = 0;
  const tick = (ms: number) => {
    const v = compute(ms);
    for (const s of subs) s(v);
    if (subs.size > 0) handle = clock.request(tick);
  };
  return {
    subscribe(fn: (v: T) => void) {
      subs.add(fn);
      if (subs.size === 1) handle = clock.request(tick);
      return () => {
        subs.delete(fn);
        if (subs.size === 0) clock.cancel(handle);
      };
    },
  };
};
