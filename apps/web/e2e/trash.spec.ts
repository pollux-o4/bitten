import { expect, test } from '@playwright/test';
import { holdRoute } from './support/hold-route';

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

test('gal_002_trash_keeps_viewer_while_moving', async ({ page, request }) => {
  const tag = `${test.info().project.name}-hold-${Date.now()}`;
  await request.post('/api/jobs', { data: { prompt: `유지1 ${tag}`, model: 'z-image-turbo', aspect: '1:1' } });
  await request.post('/api/jobs', { data: { prompt: `유지2 ${tag}`, model: 'z-image-turbo', aspect: '1:1' } });

  const hold = await holdRoute(page, '**/api/assets/trash', { method: 'POST' });

  await page.goto('/#gallery');
  const img1 = page.locator(`img[alt="유지1 ${tag}"]`);
  const img2 = page.locator(`img[alt="유지2 ${tag}"]`);
  await expect(img1).toBeVisible({ timeout: 15_000 });
  await expect(img2).toBeVisible({ timeout: 15_000 });

  const viewer = page.getByRole('dialog', { name: '이미지 보기' });

  // 1) 이동 요청 중에도 뷰어가 사라지지 않고, 끝나면 다음 사진으로 넘어간다.
  await img1.click();
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  await hold.arrived;
  await expect(viewer).toBeVisible();
  hold.release();
  await expect(page.getByRole('button', { name: '되돌리기', exact: true })).toBeVisible();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(`img[alt="유지1 ${tag}"]`)).toHaveCount(0);

  // 2) 이동 요청 중 Esc로 닫은 뒤 응답이 와도 뷰어가 다시 열리지 않는다.
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  hold.rearm();
  await img2.click();
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  await hold.arrived;
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  const done2 = page.waitForResponse(
    (res) => res.url().includes('/api/assets/trash') && res.request().method() === 'POST',
  );
  hold.release();
  await done2;
  await expect(page.getByRole('button', { name: '되돌리기', exact: true })).toBeVisible();
  await expect(viewer).toBeHidden();
});
