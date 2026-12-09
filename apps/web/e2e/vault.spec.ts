import { expect, test } from '@playwright/test';

test('gal_003_vault_setup_requires_acknowledgement_and_unlocks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  const submit = page.getByRole('button', { name: '설정 완료' });
  await expect(submit).toBeDisabled();

  await page.getByLabel('PIN 4자리').fill('1234');
  await page.getByLabel('복구 비밀번호 6자리').fill('654321');
  await expect(submit).toBeDisabled();

  await page.getByRole('checkbox').check();
  await expect(submit).toBeEnabled();
  await submit.click();

  await expect(page.getByRole('heading', { name: 'PIN 입력' })).toBeVisible();
  for (const d of ['1', '2', '3', '4']) {
    await page.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(page.getByRole('button', { name: '잠그기' })).toBeVisible();
});

test('gal_003_vault_keypad @layout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  await page.getByLabel('PIN 4자리').fill('1234');
  await page.getByLabel('복구 비밀번호 6자리').fill('654321');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '설정 완료' }).click();

  const key1 = page.getByRole('button', { name: '1', exact: true });
  const box = await key1.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});
