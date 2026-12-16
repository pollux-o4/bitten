import { expect, test } from '@playwright/test';
import { importGraph } from './steps/custom';
import { layoutFaults } from './support/layout-probe';

// UI-007: 실제 앱에서도 화면이 깨지지 않는다(모든 상태는 stories-layout.spec이 본다).
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };

test.beforeEach(({ page }) => page.setViewportSize({ width: 320, height: 640 }));

test('ui_007_e2e 좁은 화면에서도 화면이 옆으로 밀리지 않는다', { tag: '@layout' }, async ({ page }) => {
  for (const view of ['home', 'gallery', 'vault', 'workflow', 'models', 'settings']) {
    await page.goto(`/#${view}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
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

// 홈은 넓은 칸에서 만들기|결과 2열(결과가 첫 화면에 보임), 좁은 칸에서는 만들기 위·결과 아래로 쌓인다.
for (const [width, duo] of [
  [768, false],
  [1280, true],
  [1920, true],
] as const)
  test(`ui_007_home_columns ${width}`, { tag: '@layout' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#home');
    const compose = page.locator('.home .compose');
    const outcome = page.locator('.home .outcome');
    await expect(outcome).toBeVisible();
    const [a, b] = [await compose.boundingBox(), await outcome.boundingBox()];
    if (!a || !b) throw new Error('홈 열 없음');
    if (duo) {
      expect(a.x + a.width).toBeLessThanOrEqual(b.x);
      expect(Math.abs(a.y - b.y)).toBeLessThan(2);
      expect(b.y).toBeLessThan(900);
      // 결과 열 아래 빈 칸 없음: 만들기 열이 더 길면 결과 무대가 그 높이까지 는다.
      expect(b.y + b.height).toBeGreaterThanOrEqual(a.y + a.height - 4);
    } else expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    // 넓은 화면은 내용 폭 1440까지 쓴다(좌우 빈 여백이 내용보다 크지 않게).
    if (width === 1920) expect(a.width + b.width).toBeGreaterThan(1300);
    expect(await layoutFaults(page)).toEqual([]);
  });

// 넓은 화면: 커스텀 추가하기 칩은 넘겨 숨지 않고 늘 보이며, 떠 있는 도우미 단추는 홈 내용과 겹치지 않는다.
for (const width of [1280, 1440, 1920])
  test(`ui_007_home_chrome ${width}`, { tag: '@layout' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#home');
    await expect(page.locator('.home .compose')).toBeVisible();
    await expect(page.getByRole('button', { name: '추가하기' })).toBeInViewport({ ratio: 1 });
    // 줄바꿈 칩은 폭 상한(11rem) 안: 긴 이름 하나가 줄을 독차지하지 않는다.
    for (const w of await page
      .locator('.home .b-chips > *')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width)))
      expect(w).toBeLessThanOrEqual(177);
    const fab = page.locator('.fd .launch');
    if (await fab.isVisible()) {
      const [f, h] = [await fab.boundingBox(), await page.locator('.home').boundingBox()];
      if (!f || !h) throw new Error('상자 없음');
      expect(f.x).toBeGreaterThanOrEqual(h.x + h.width);
    }
  });
