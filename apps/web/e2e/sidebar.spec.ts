import { expect, type Page, test } from '@playwright/test';

// UI-009: 사이드바는 접고 펴도 마크·아이콘이 같은 자리에 있다. 바뀌는 건 폭과 글자뿐.
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;

/** 마크와 아이콘의 왼쪽 위 좌표, 고른 항목의 크기. 폭 전환이 끝난 뒤에 잰다. */
const measure = (page: Page) =>
  page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((a) => a.finished));
    const box = (el: Element | null) => {
      const r = (el as Element).getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const at = (el: Element) => {
      const { x, y } = box(el);
      return [x, y];
    };
    return {
      mark: at(document.querySelector('nav .mark') as Element),
      icons: [...document.querySelectorAll('nav .ico')].map(at),
      current: box(document.querySelector('nav [aria-current=page]')),
    };
  });

test('ui_009_e2e_side_rail 접고 펴도 마크·아이콘이 제자리고 접힌 고른 배경은 정사각형이다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${STORYBOOK}/iframe.html?id=components-surface-glass-nav--side-bar&viewMode=story`);
  const toggle = page.getByRole('button', { name: '사이드바 접기·펼치기' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const open = await measure(page);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const rail = await measure(page);

  expect(rail.mark).toEqual(open.mark);
  expect(rail.icons).toEqual(open.icons);
  expect(rail.mark[0]).toBe(open.icons[0]?.[0]);
  expect(rail.current.w).toBe(rail.current.h);
});
