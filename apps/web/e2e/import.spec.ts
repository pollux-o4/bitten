import { expect, test } from '@playwright/test';

// gal_005: 가짜 엔진의 bitten 밖 결과가 가져와져 갤러리 사진에 출처 배지가 보이고 '다시 만들기'가 동작한다.
test('gal_005_e2e 가짜 엔진의 외부 결과가 가져와져 출처 배지가 보이고 다시 만들기가 동작한다', async ({ page }) => {
  await page.goto('/#gallery');
  await expect(page.getByRole('heading', { name: '갤러리' })).toBeVisible();

  const originBadge = page.getByText('ComfyUI에서 만듦').first();
  await expect(originBadge).toBeVisible({ timeout: 15_000 });

  // 출처 배지가 붙은 사진 카드 클릭 → 뷰어에서 '이 프롬프트로'(다시 만들기) 동작 확인
  await originBadge.locator('..').locator('img').click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeVisible();

  await viewer.getByRole('button', { name: '이 프롬프트로' }).click();
  await expect(viewer).toBeHidden();
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '프롬프트' })).toBeVisible();
});
