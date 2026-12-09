import { expect, test } from '@playwright/test';

test('bak_001_settings_backup_no_raw_json_or_paths', async ({ page }) => {
  await page.goto('/#/settings');
  const bodyText = (await page.locator('body').textContent()) ?? '';
  expect(bodyText).not.toContain('{');
  expect(bodyText).not.toContain('.json');
  expect(bodyText).not.toMatch(/\/[a-z]+\/[a-z]+/i);
});
