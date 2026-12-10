import { expect, type Page, test } from '@playwright/test';

// UI-003: 어떤 이름이 들어와도 화면이 옆으로 밀리지 않는다. 가로로 넘기는 줄(.b-scroll-x)만 예외다.
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };

/** 가로로 넘친 스크롤 칸들. 숨긴 넘침(hidden)도 내용이 잘린 것이라 함께 잡는다. */
const sideways = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll<HTMLElement>('body *')]
      .filter((e) => {
        if (e.closest('.b-scroll-x, svg') || e.scrollWidth - e.clientWidth <= 1) return false;
        const c = getComputedStyle(e);
        const scrolls = /auto|scroll|hidden/.test(c.overflowX) && /auto|scroll/.test(c.overflowY);
        return e === document.documentElement || scrolls;
      })
      .map((e) => `${e.tagName}.${e.className} ${e.scrollWidth}>${e.clientWidth}`),
  );

test.beforeEach(({ page }) => page.setViewportSize({ width: 320, height: 640 }));

test('ui_003_e2e 좁은 화면에서도 화면이 옆으로 밀리지 않는다', { tag: '@layout' }, async ({ page }) => {
  for (const view of ['home', 'gallery', 'vault', 'workflow', 'models', 'settings']) {
    await page.goto(`/#${view}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await sideways(page), view).toEqual([]);
  }
});

for (const width of [320, 1280]) {
  test(`ui_003_e2e 긴 이름이 새 폴더 시트를 밀어내지 않는다 ${width}`, { tag: '@layout' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    const name = `${'wan2.2_i2v_high_noise_'.repeat(6)}${test.info().project.name}${width}`;
    await page.goto('/#workflow');
    await page
      .getByLabel('워크플로 파일 고르기')
      .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(UI)) });
    await page.getByRole('button', { name: '목록으로' }).click();
    await page.getByRole('button', { name: '새 폴더' }).click();
    const row = page.getByRole('checkbox', { name });
    await expect(row).toBeVisible();
    expect(await sideways(page)).toEqual([]);
    await row.scrollIntoViewIfNeeded();
    // 체크 동그라미까지 화면 안에 보인다.
    await expect(row.locator('.lr__check')).toBeInViewport({ ratio: 1 });
  });
}
