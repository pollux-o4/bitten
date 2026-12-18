import { expect, test } from '@playwright/test';
import { importGraph } from './steps/custom';

// UI-007: 시트가 열리고 닫혀도 뒤 화면이 옆으로 흔들리지 않는다.
// 넓은 화면의 막대 자리(both-edges)를 스크롤 잠금이 덮어쓰면 한쪽 자리가 빠져 화면이 막대 폭만큼 밀린다.
// 헤드리스 Chromium은 루트의 양쪽 자리를 그리지 않아 위치만으로는 못 잡으므로 실제 적용 값도 함께 본다.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };

test('ui_007_e2e 시트를 열고 닫아도 뒤 화면이 흔들리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await importGraph(page, `shake-${test.info().project.name}`, UI);
  await page.getByRole('button', { name: '목록으로' }).click();
  const anchor = page.getByRole('button', { name: '새 폴더' });
  // 화면 전환이 끝나 자리가 멈춘 뒤를 기준으로 삼는다.
  await expect(page.locator('[class*="-leave-active"], [class*="-enter-active"]')).toHaveCount(0);
  const frame = async () => ({
    x: (await anchor.boundingBox())?.x,
    gutter: await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter),
  });
  const before = await frame();
  expect(before.gutter).toBe('stable both-edges');
  await anchor.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await frame()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await frame()).toEqual(before);
});
