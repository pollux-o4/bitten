import { expect, test } from '@playwright/test';
import { SCENARIOS, type Scenario, seedGallery, takeShift, watchShift } from './support/gallery-seeds';
import { layoutFaults } from './support/layout-probe';

// GAL-001 · UI-007: 극한 목록에서도 갤러리·살짝 보기가 깨지거나 흔들리지 않는다.
const SHIFT_MAX = 0.001;

for (const scenario of Object.keys(SCENARIOS) as Scenario[])
  test(`gal_001_extreme ${scenario}`, { tag: '@layout' }, async ({ page }) => {
    await watchShift(page);
    await seedGallery(page, scenario);
    await page.goto('/#gallery');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await layoutFaults(page)).toEqual([]);
    expect(await takeShift(page)).toBeLessThan(SHIFT_MAX);

    const stack = page.locator('.stk').first();
    if (!(await stack.count())) return;
    await stack.click();
    const cards = page.locator('.peek__card');
    await expect(cards.first()).toBeVisible();
    for (const el of [...(await cards.all()), page.locator('.peek__act')])
      await expect(el).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(cards).toHaveCount(0);
  });

test('gal_001_filter_tabs_do_not_shift_header', { tag: '@layout' }, async ({ page }) => {
  await seedGallery(page, 'many');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  const head = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.gal .head h1, .gal .head [role="radio"], .gal .head .head-end > *')].map((e) => {
        const r = e.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`;
      }),
    );
  const first = await head();
  for (const name of ['즐겨찾기', '휴지통', '전체']) {
    await page.getByRole('radio', { name }).click();
    expect(await head(), name).toEqual(first);
  }
});
