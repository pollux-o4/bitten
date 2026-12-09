import { expect, test } from '@playwright/test';

// gen_001 · gal_001 · gal_002: 프롬프트 → 생성(가짜 엔진) → 갤러리 → 뷰어 → 휴지통·되돌리기
test('gen_001_e2e 프롬프트로 생성하면 갤러리와 뷰어에 결과가 나온다', { tag: '@layout' }, async ({ page }) => {
  const prompt = `e2e 세라믹 머그 ${test.info().project.name} ${Date.now()}`;
  await page.goto('/#home');
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  const go = page.getByRole('button', { name: '생성' });
  await expect(go).toBeDisabled();
  await page.getByRole('textbox', { name: '프롬프트' }).fill(prompt);
  // 비율 다이얼: ↓는 이전 값으로 순환하므로 1:1에서 16:9가 된다.
  const aspect = page.getByRole('spinbutton', { name: '비율' });
  await aspect.press('ArrowDown');
  await expect(aspect).toHaveAttribute('aria-valuetext', '16:9');
  await go.click();
  // job_002: SSE로 단계 진행이 HUD에 보인다(가짜 엔진은 3단계).
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /\/3단계/ })
      .first(),
  ).toBeVisible({ timeout: 5_000 });
  // 진행 중이면 HUD, 끝나면 결과 이미지
  await expect(page.getByRole('img', { name: prompt }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(`img[alt="${prompt}"]`).first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: '갤러리' }).click();
  await expect(page.getByRole('heading', { name: '갤러리' })).toBeVisible();
  await page.locator(`img[alt="${prompt}"]`).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText(prompt)).toBeVisible();
  await expect(viewer.getByText('1344×768')).toBeVisible();

  await viewer.getByRole('button', { name: '즐겨찾기' }).click();
  await expect(viewer.getByRole('button', { name: '즐겨찾기 해제' })).toBeVisible();

  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  // 지우면 뷰어는 다음 사진으로 넘어가거나(사진 앱) 마지막 한 장이면 닫힌다.
  if (await viewer.isVisible()) await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page.locator(`img[alt="${prompt}"]`)).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.locator(`img[alt="${prompt}"]`).first()).toBeVisible();
});
