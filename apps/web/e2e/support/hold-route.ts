import type { Page, Route } from '@playwright/test';

export type Hold = {
  arrived: Promise<void>;
  release(): void;
  rearm(): void;
};

/** 지정한 요청의 응답을 테스트가 release()를 부를 때까지 붙잡는다. */
export async function holdRoute(
  page: Page,
  url: string,
  opts?: { method?: string; respond?: (route: Route) => Promise<void> },
): Promise<Hold> {
  let markArrived = () => {};
  let releaseGate = () => {};
  let gate: Promise<void> = Promise.resolve();

  const hold: Hold = {
    arrived: Promise.resolve(),
    release() {
      releaseGate();
    },
    rearm() {
      hold.arrived = new Promise<void>((r) => {
        markArrived = r;
      });
      gate = new Promise<void>((r) => {
        releaseGate = r;
      });
    },
  };
  hold.rearm();

  await page.route(url, async (route) => {
    if (opts?.method && route.request().method() !== opts.method) return route.continue();
    markArrived();
    await gate;
    if (opts?.respond) await opts.respond(route);
    else await route.continue();
  });

  return hold;
}
