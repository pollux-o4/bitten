import { expect, test } from '@playwright/test';
import { importGraph } from './steps/custom';
import { finishMotion, layoutFaults } from './support/layout-probe';

// UI-007: 실제 앱에서도 화면이 깨지지 않는다(모든 상태는 stories-layout.spec이 본다).
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };

test.beforeEach(({ page }) => page.setViewportSize({ width: 320, height: 640 }));

test('ui_007_e2e 좁은 화면에서도 화면이 옆으로 밀리지 않는다', { tag: '@layout' }, async ({ page }) => {
  for (const view of ['home', 'gallery', 'vault', 'workflow', 'models', 'settings']) {
    await page.goto(`/#${view}`);
    await expect(page.locator('[aria-current="page"]')).toBeVisible();
    expect(await layoutFaults(page), view).toEqual([]);
  }
});

for (const width of [320, 1280]) {
  test(`ui_007_e2e 긴 이름이 새 폴더 시트를 밀어내지 않는다 ${width}`, { tag: '@layout' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    const name = `${'wan2.2_i2v_high_noise_'.repeat(6)}${test.info().project.name}${width}`;
    await importGraph(page, name, UI);
    await page.getByRole('button', { name: '목록으로' }).click();
    await page.getByRole('button', { name: '새 폴더' }).click();
    const row = page.getByRole('checkbox', { name });
    await expect(row).toBeVisible();
    expect(await layoutFaults(page)).toEqual([]);
    await row.scrollIntoViewIfNeeded();
    // 체크 동그라미까지 화면 안에 보인다.
    await expect(row.locator('.lr__check')).toBeInViewport({ ratio: 1 });
  });
}

// UI-007 홈: 넓은 칸은 만들기|결과 2열(결과 첫 화면·두 열 바닥 맞춤·칩 줄바꿈), 좁은 칸은 쌓인다. 폭을 직접 정하니 데스크톱 프로젝트에서만.
for (const [width, duo] of [
  [768, false],
  [1280, true],
  [1920, true],
] as const)
  test(`ui_007_home_columns ${width}`, { tag: '@layout' }, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', '폭 고정 검사');
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#home');
    const [compose, outcome] = [page.locator('.home .compose'), page.locator('.home .outcome')];
    await expect(outcome).toBeVisible();
    await finishMotion(page);
    const [a, b] = [await compose.boundingBox(), await outcome.boundingBox()];
    if (!a || !b) throw new Error('홈 열 없음');
    if (!duo) return expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect(a.x + a.width).toBeLessThanOrEqual(b.x);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.y + b.height).toBeGreaterThanOrEqual(a.y + a.height - 4);
    if (width === 1920) expect(a.width + b.width).toBeGreaterThan(1300);
    await expect(page.getByRole('button', { name: '추가하기' })).toBeInViewport({ ratio: 1 });
    const chips = await page
      .locator('.home .b-chips > *')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(Math.max(...chips)).toBeLessThanOrEqual(177);
    expect(await layoutFaults(page)).toEqual([]);
  });
