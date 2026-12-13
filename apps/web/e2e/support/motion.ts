import type { Page } from '@playwright/test';

// UI-006 움직임 검증: 동작 하나 사이에 실제로 시작된 전환·애니메이션을 기록한다.
// 정적 검사(motion.ts)는 선언만 보므로, 여기서는 브라우저가 그 움직임을 실제로 돌렸는지 본다.
export type Motion = { cls: string; prop: string; pseudo: string; name: string };

/** 페이지에 기록기를 건다(이동 전에 부른다). */
export const recordMotion = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __motion: Motion[] };
    w.__motion = [];
    const add = (e: Event) => {
      const t = e.target as Element;
      const ev = e as TransitionEvent & AnimationEvent;
      w.__motion.push({
        cls: `${t.tagName.toLowerCase()} ${t.getAttribute('class') ?? ''}`,
        prop: ev.propertyName ?? '',
        pseudo: ev.pseudoElement ?? '',
        name: ev.animationName ?? '',
      });
    };
    for (const k of ['transitionrun', 'animationstart']) document.addEventListener(k, add, true);
  });

/** 기록을 비우고 act를 한 뒤, 잠시 동안 시작된 움직임을 돌려준다. */
export async function motionDuring(page: Page, act: () => Promise<unknown>, settle = 700): Promise<Motion[]> {
  await page.evaluate(() => ((window as unknown as { __motion: Motion[] }).__motion = []));
  await act();
  await page.waitForTimeout(settle);
  return page.evaluate(() => (window as unknown as { __motion: Motion[] }).__motion);
}
