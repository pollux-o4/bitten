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

// GAL-001 성능 계약(프레임 수치 대신 결정적인 구조로 잰다): 칸 수는 장 수가 아닌 화면에 비례하고,
// 밀도를 바꿔도 보던 칸이 제자리에 남는다(흔들림 0).
test('gal_001_window 많은 목록도 화면 근처 칸만 그리고 밀도 변경에 보던 칸이 고정된다', async ({ page }) => {
  await seedGallery(page, 'many');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  const cells = page.locator('[data-cell]');
  await expect(cells.first()).toBeVisible();
  expect(await cells.count()).toBeLessThan(200); // 400장 중 일부만

  await page.mouse.wheel(0, 2400);
  await page.waitForTimeout(300);
  const probe = () =>
    page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('[data-cell]')].find(
        (c) => c.getBoundingClientRect().top >= 80,
      );
      return el ? { id: el.dataset.cell, top: el.getBoundingClientRect().top } : null;
    });
  const before = await probe();
  expect(before).not.toBeNull();
  await page.keyboard.press('-');
  await page.waitForTimeout(800); // 이음 전환이 끝난 뒤
  const after = await page.evaluate(
    (id) => document.querySelector<HTMLElement>(`[data-cell="${CSS.escape(id ?? '')}"]`)?.getBoundingClientRect().top,
    before?.id,
  );
  expect(Math.abs((after ?? 1e9) - (before?.top ?? 0))).toBeLessThan(2 * 140); // 한 줄 안에 남는다
});
