import { expect, test } from '@playwright/test';
import { holdRoute } from './support/hold-route';
import { seedJob } from './support/seed-job';

// gal_002 휴지통: 삭제 → 휴지통 탭 → 복구, 영구 삭제 확인 문구
test('gal_002_trash 삭제 후 휴지통에서 복구 및 영구 삭제 확인 문구 표시', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `휴지통 ${tag}`);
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

  await page.getByRole('radio', { name: '휴지통', exact: true }).click();
  const trashed = page.locator(`img[alt="휴지통 ${tag}"]`);
  await expect(trashed).toBeVisible();
  await trashed.click();

  await page.getByRole('button', { name: '영구 삭제' }).click();
  const alert = page.getByRole('alertdialog', { name: '1장을 영구 삭제할까요?' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('ComfyUI 폴더의 원본까지 삭제 · 되돌릴 수 없음');
  await alert.getByRole('button', { name: '취소' }).click();
  await expect(alert).toBeHidden();

  await page.getByRole('button', { name: '복구' }).click();
  await page.getByRole('radio', { name: '전체', exact: true }).click();
  await expect(page.locator(`img[alt="휴지통 ${tag}"]`)).toBeVisible();
});

test('gal_002_trash_keeps_viewer_while_moving 옮기는 중에도 뷰어 유지, 닫은 뒤엔 다시 안 열림, 되돌리기로 원복', async ({
  page,
  request,
}) => {
  const tag = `${test.info().project.name}-hold-${Date.now()}`;
  await seedJob(request, `유지1 ${tag}`);
  await seedJob(request, `유지2 ${tag}`);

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
  await expect(viewer).toBeHidden();
  // 3) 되돌리기 토스트로 원복.
  await expect(img2).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(img2).toBeVisible();
});

/** 알림이 아래 막대(탭 바·고르기 막대)나 뷰어 시트를 가리지 않는다: 보이는 상자끼리 겹치지 않음. */
async function expectToastClear(page: import('@playwright/test').Page, others: string) {
  const toast = page.locator('.toast[role="status"]');
  await expect(toast).toBeVisible();
  await page.waitForTimeout(400); // 떠오르는 전환이 끝난 자리
  const t = await toast.boundingBox();
  const boxes = await page
    .locator(others)
    .evaluateAll((els) =>
      els
        .filter((e) => getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.1)
        .map((e) => e.getBoundingClientRect().toJSON() as DOMRect),
    );
  for (const b of boxes) {
    const overlap = t && t.x < b.x + b.width && b.x < t.x + t.width && t.y < b.y + b.height && b.y < t.y + t.height;
    expect(overlap, `알림이 ${JSON.stringify(b)}를 가림`).toBeFalsy();
  }
}

// gal_002_toast_clear: 뷰어에서 지울 때·휴지통에서 영구 삭제할 때 알림이 막대·시트 버튼과 겹치지 않는다
test('gal_002_toast_clear 삭제 알림은 아래 막대와 뷰어 버튼을 가리지 않는다', { tag: '@layout' }, async ({
  page,
  request,
}) => {
  const tag = `겹침 ${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `${tag} 1`);
  await seedJob(request, `${tag} 2`);
  await page.goto('/#gallery');
  const img = page.locator(`img[alt="${tag} 1"]`);
  await expect(img).toBeVisible({ timeout: 15_000 });
  await img.click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  await expectToastClear(page, '.viewer .sheet button, .viewer .sheet a');
  await page.keyboard.press('Escape');

  await page.getByRole('radio', { name: '휴지통', exact: true }).click();
  await page.locator(`img[alt="${tag} 1"]`).click();
  const bar = page.getByRole('toolbar', { name: '휴지통 작업' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: '영구 삭제' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '영구 삭제' }).click();
  await expect(bar).toBeHidden();
  await expectToastClear(page, 'nav, [role="toolbar"]');
});
