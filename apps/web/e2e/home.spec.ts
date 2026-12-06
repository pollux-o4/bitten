import { expect, test } from '@playwright/test';

test('홈 셸이 탭 바·엔진 상태와 함께 뜬다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주요 화면' })).toBeVisible();
  await expect(page.getByRole('button', { name: '홈' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('fake', { exact: true }).first()).toBeVisible();
});
