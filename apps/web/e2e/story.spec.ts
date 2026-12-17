import { expect, type Page, test } from '@playwright/test';

// SHARE-015 스토리 보기: 가짜 host(Storybook 미리보기 서버)의 서클 시나리오.
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;
const story = (page: Page, id: string) =>
  page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
const circle = (page: Page) => page.getByRole('list', { name: '서클' });

test('share_015_e2e_open 동그라미를 누르면 진행 막대·답장 칸이 있는 보기가 열리고, Esc로 닫으면 링은 봄·포커스는 동그라미로', async ({
  page,
}) => {
  await story(page, 'app-공통-피드--circle');
  const who = circle(page).getByRole('button', { name: '지수, 새 소식 있음' });
  await who.click();
  const viewer = page.getByRole('dialog', { name: '지수님의 소식' });
  await expect(viewer.getByRole('textbox', { name: '지수님에게 답장하기…' })).toBeVisible();
  await expect(viewer.getByRole('list', { name: /개 중 1번째/ })).toBeVisible();
  // 길게 누르기 = 멈춤(위아래 숨김), 떼면 다시.
  const stage = viewer.locator('.stage');
  const box = await stage.boundingBox();
  if (!box) throw new Error('stage');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(viewer.locator('.top')).toHaveCSS('opacity', '0');
  await page.mouse.up();
  await expect(viewer.locator('.top')).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(circle(page).getByRole('button', { name: '지수', exact: true })).toBeFocused();
});

test('share_015_e2e_swipe 아래로 쓸어 놓으면 닫히고, 짧게 쓸면 제자리로 돌아온다 @layout', async ({ page }) => {
  await story(page, 'app-공통-피드--circle');
  await circle(page).getByRole('button', { name: '지수, 새 소식 있음' }).click();
  const viewer = page.getByRole('dialog', { name: '지수님의 소식' });
  const card = viewer.locator('.card');
  await expect(card).toBeVisible();
  // 열림 모션이 끝난 뒤 잰다.
  await page.waitForTimeout(400);
  const box = await card.boundingBox();
  if (!box) throw new Error('card');
  // 모바일은 전체 화면, 데스크톱은 9:16 카드.
  const vw = page.viewportSize()?.width ?? 0;
  if (vw < 768) expect(box.width).toBeGreaterThan(vw - 2);
  else expect(box.width / box.height).toBeCloseTo(9 / 16, 1);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  // 짧고 느린 쓸기 → 제자리.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 40, { steps: 8 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(viewer).toBeVisible();
  await expect.poll(() => card.evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
  // 길게 쓸기 → 닫힘.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + box.height * 0.4, { steps: 10 });
  await page.mouse.up();
  await expect(viewer).toHaveCount(0);
});

test('share_015_e2e_keys →로 다음 사람까지 넘기고 마지막에서 닫힌다', async ({ page }) => {
  await story(page, 'components-structure-photos-circle-profile--story');
  await page.getByRole('list', { name: '서클' }).getByRole('button', { name: '지수, 새 소식 있음' }).click();
  const viewer = page.getByRole('dialog');
  await expect(viewer).toHaveAccessibleName('지수님의 소식');
  await expect(viewer.getByRole('list', { name: '3개 중 2번째' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByRole('list', { name: '3개 중 3번째' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByRole('list', { name: '3개 중 2번째' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(viewer).toHaveAccessibleName(/두번째계정님의 소식/);
  await page.keyboard.press('ArrowRight');
  await expect(viewer).toHaveCount(0);
  await expect(page.getByTestId('seen')).toHaveText('j2,j3,h1');
});
