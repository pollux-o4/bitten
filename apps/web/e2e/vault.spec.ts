import { expect, test } from '@playwright/test';

test('gal_003_vault_setup_requires_acknowledgement_and_unlocks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  const submit = page.getByRole('button', { name: '설정 완료' });
  await expect(submit).toBeDisabled();

  const pinGroup = page.getByRole('group', { name: 'PIN 4자리' });
  for (const d of ['1', '2', '3', '4']) {
    await pinGroup.getByRole('button', { name: d, exact: true }).click();
  }

  const recoveryGroup = page.getByRole('group', { name: '복구 비밀번호 6자리' });
  for (const d of ['6', '5', '4', '3', '2', '1']) {
    await recoveryGroup.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(submit).toBeDisabled();

  await page.getByRole('switch', { name: '네, 둘 다 잊으면 복구할 수 없음을 확인했어요' }).click();
  await expect(submit).toBeEnabled();
  await submit.click();

  await expect(page.getByRole('heading', { name: 'PIN 입력' })).toBeVisible();
  const unlockGroup = page.getByRole('group', { name: 'PIN 입력' });
  for (const d of ['1', '2', '3', '4']) {
    await unlockGroup.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(page.getByRole('button', { name: '잠그기' })).toBeVisible();
});

test('gal_003_vault_keypad @layout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  const pinGroup = page.getByRole('group', { name: 'PIN 4자리' });
  for (const d of ['1', '2', '3', '4']) {
    await pinGroup.getByRole('button', { name: d, exact: true }).click();
  }

  const recoveryGroup = page.getByRole('group', { name: '복구 비밀번호 6자리' });
  for (const d of ['6', '5', '4', '3', '2', '1']) {
    await recoveryGroup.getByRole('button', { name: d, exact: true }).click();
  }

  await page.getByRole('switch', { name: '네, 둘 다 잊으면 복구할 수 없음을 확인했어요' }).click();
  await page.getByRole('button', { name: '설정 완료' }).click();

  const key1 = page.getByRole('group', { name: 'PIN 입력' }).getByRole('button', { name: '1', exact: true });
  const box = await key1.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
});
