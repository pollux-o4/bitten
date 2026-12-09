import { expect, test } from '@playwright/test';

test('gal_003_vault_setup_requires_acknowledgement_and_unlocks', async ({ page }) => {
  await page.goto('/#gallery');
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

// 설정은 호스트에 한 번뿐이라 레이아웃 검사는 상태를 바꾸지 않는다: 보이는 키패드(설정 또는 잠금)가 화면 안에 들어오는지만 본다.
test('gal_003_vault_keypad @layout', async ({ page }) => {
  await page.goto('/#gallery');
  await page.getByRole('button', { name: '비밀 폴더' }).click();
  const pad = page.getByRole('group', { name: /PIN/ }).first();
  await expect(pad).toBeVisible();
  const viewport = page.viewportSize();
  for (const d of ['1', '5', '9', '0']) {
    const box = await pad.getByRole('button', { name: d, exact: true }).boundingBox();
    expect(box).not.toBeNull();
    expect(box && box.x + box.width).toBeLessThanOrEqual(viewport?.width ?? 0);
    // 손가락 터치 목표 44px 이상
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});
