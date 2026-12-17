import { expect, type Page } from '@playwright/test';

export async function expectTab(page: Page, name: string | RegExp) {
  await expect(page.getByRole('button', { name }).and(page.locator('[aria-current="page"]'))).toBeVisible();
}
