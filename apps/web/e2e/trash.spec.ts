import { expect, test } from '@playwright/test';

// gal_002 휴지통: 삭제 → 휴지통 탭 → 복구, 영구 삭제 확인 문구
test('gal_002_trash 삭제 후 휴지통에서 복구 및 영구 삭제 확인 문구 표시', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await request.post('/api/jobs', { data: { prompt: `휴지통 ${tag}`, model: 'z-image-turbo', aspect: '1:1' } });
  await page.goto('/#gallery');

  const img = page.locator(`img[alt="휴지통 ${tag}"]`);
  await expect(img).toBeVisible({ timeout: 15_000 });
  await img.click();

  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  // 지우면 뷰어는 다음 사진으로 넘어가거나(사진 앱) 마지막 한 장이면 닫힌다.
  if (await viewer.isVisible()) await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(img).toHaveCount(0);

  await page.getByRole('group', { name: '보기' }).getByRole('button', { name: '휴지통', exact: true }).click();
  const trashed = page.locator(`img[alt="휴지통 ${tag}"]`);
  await expect(trashed).toBeVisible();
  await trashed.click();

  await page.getByRole('button', { name: '영구 삭제' }).click();
  const alert = page.getByRole('alertdialog', { name: '1장을 영구 삭제할까요?' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('ComfyUI 폴더의 원본까지 지워지고 되돌릴 수 없어요');
  await alert.getByRole('button', { name: '취소' }).click();
  await expect(alert).toBeHidden();

  await page.getByRole('button', { name: '복구' }).click();
  await page.getByRole('group', { name: '보기' }).getByRole('button', { name: '전체', exact: true }).click();
  await expect(page.locator(`img[alt="휴지통 ${tag}"]`)).toBeVisible();
});

test('gal_002_trash 삭제 후 되돌리기 토스트로 원복', async ({ page, request }) => {
  const tag = `${test.info().project.name}-undo-${Date.now()}`;
  await request.post('/api/jobs', { data: { prompt: `원복 ${tag}`, model: 'z-image-turbo', aspect: '1:1' } });
  await page.goto('/#gallery');

  const img = page.locator(`img[alt="원복 ${tag}"]`);
  await expect(img).toBeVisible({ timeout: 15_000 });
  await img.click();

  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  // 지우면 뷰어는 다음 사진으로 넘어가거나(사진 앱) 마지막 한 장이면 닫힌다.
  if (await viewer.isVisible()) await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(img).toHaveCount(0);

  const undoBtn = page.getByRole('button', { name: '되돌리기', exact: true });
  await expect(undoBtn).toBeVisible();
  await undoBtn.click();

  await expect(img).toBeVisible();
});
