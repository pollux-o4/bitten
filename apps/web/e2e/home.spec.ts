import { expect, test } from '@playwright/test';

test('홈 셸이 탭 바·엔진 상태와 함께 뜬다', { tag: '@layout' }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주요 화면' })).toBeVisible();
  await expect(page.getByRole('button', { name: '홈' })).toHaveAttribute('aria-current', 'page');
  // HOST-001: 켜진 엔진의 VRAM이 홈 상태 타일에 보인다(가짜 엔진 이름은 fake).
  await expect(page.getByText('VRAM · fake', { exact: true }).first()).toBeVisible();
});
