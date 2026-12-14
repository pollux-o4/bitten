import { expect, test } from '@playwright/test';
import { seedJob } from './support/seed-job';

// core_m2 저장 공간: 설정에 공간 막대 표시, 휴지통 비우기 바로 가기 동작
test('core_m2_space 설정에 공간 막대 표시 및 휴지통 비우기 바로 가기 동작 @global', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `공간 ${tag}`);
  await page.goto('/#gallery');

  const img = page.locator(`img[alt="공간 ${tag}"]`);
  await expect(img).toBeVisible({ timeout: 15_000 });
  await img.click();

  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  // 지우면 뷰어는 다음 사진으로 넘어가거나(사진 앱) 마지막 한 장이면 닫힌다.
  await expect(img).toHaveCount(0);

  await page.goto('/#settings/engine');
  const spaceBar = page.getByTestId('space-bar');
  await expect(spaceBar).toBeVisible();

  const emptyTrashBtn = page.getByTestId('space-empty-trash');
  await expect(emptyTrashBtn).toBeVisible();
  await emptyTrashBtn.click();
  await expect(emptyTrashBtn).toHaveCount(0);
});
