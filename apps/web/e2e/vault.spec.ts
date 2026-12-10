import { expect, test } from '@playwright/test';
import { holdRoute } from './support/hold-route';

test('gal_003_vault_setup_requires_acknowledgement_and_unlocks', async ({ page, request }) => {
  const tag = `${test.info().project.name}-vault-${Date.now()}`;
  await request.post('/api/jobs', { data: { prompt: `비밀 ${tag}`, model: 'z-image-turbo', aspect: '1:1' } });

  await page.goto('/#gallery');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  const setupHeading = page.getByRole('heading', { name: '비밀 폴더를 열 PIN을 정하세요' });
  const pinHeading = page.getByRole('heading', { name: 'PIN 입력' });
  const lockBtn = page.getByRole('button', { name: '잠그기' });

  await expect(setupHeading.or(pinHeading).or(lockBtn)).toBeVisible();

  // 설정은 단계마다 키패드 하나: PIN → 복구 비밀번호 → 다짐을 켜야 완료가 눌린다.
  if (await setupHeading.isVisible()) {
    const pinGroup = page.getByRole('group', { name: 'PIN 4자리' });
    for (const d of ['1', '2', '3', '4']) await pinGroup.getByRole('button', { name: d, exact: true }).click();

    const recoveryGroup = page.getByRole('group', { name: '복구 비밀번호 6자리' });
    await expect(page.getByRole('group', { name: 'PIN 4자리' })).toHaveCount(0);
    for (const d of ['6', '5', '4', '3', '2', '1'])
      await recoveryGroup.getByRole('button', { name: d, exact: true }).click();

    const submit = page.getByRole('button', { name: '설정 완료' });
    await expect(submit).toBeDisabled();
    await page.getByRole('switch', { name: '네, 둘 다 잊으면 복구할 수 없음을 확인했어요' }).click();
    await expect(submit).toBeEnabled();
    await submit.click();
  }

  if (!(await lockBtn.isVisible())) {
    await expect(pinHeading).toBeVisible();
    const unlockGroup = page.getByRole('group', { name: 'PIN 4자리' });
    for (const d of ['1', '2', '3', '4']) await unlockGroup.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(lockBtn).toBeVisible();

  // 전체 흐름: 갤러리에서 사진 이동 → 잠금 → PIN 열기
  await page.goto('/#gallery');
  const img = page.locator(`img[alt="비밀 ${tag}"]`);
  await expect(img).toBeVisible({ timeout: 15_000 });

  const assetsRes = await request.get('/api/assets');
  const assets = (await assetsRes.json()) as Array<{ id: string; prompt: string }>;
  const target = assets.find((a) => a.prompt === `비밀 ${tag}`);
  expect(target).toBeDefined();
  if (!target) throw new Error('target asset not found');
  await request.post('/api/assets/vault', { data: { ids: [target.id] } });

  await page.getByRole('button', { name: '비밀 폴더' }).click();
  await expect(page.locator(`img[alt="비밀 ${tag}"]`)).toBeVisible();

  await page.getByRole('button', { name: '잠그기' }).click();
  await expect(page.getByRole('heading', { name: 'PIN 입력' })).toBeVisible();

  const relockGroup = page.getByRole('group', { name: 'PIN 4자리' });
  for (const d of ['1', '2', '3', '4']) {
    await relockGroup.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(page.getByRole('button', { name: '잠그기' })).toBeVisible();
});

// 설정은 호스트에 한 번뿐이라 레이아웃 검사는 상태를 바꾸지 않는다: 병렬 테스트의 금고 상태 변경과 격리해 키패드 배치를 본다.
test('gal_003_vault_keypad @layout', async ({ page }) => {
  await page.route('**/api/vault', (route) => route.fulfill({ json: { configured: false, unlocked: false } }));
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

test('gal_003_vault_waits_for_status', async ({ page }) => {
  const hold = await holdRoute(page, '**/api/vault', {
    respond: (route) => route.fulfill({ json: { configured: true, unlocked: false } }),
  });

  await page.goto('/#gallery');
  await page.getByRole('button', { name: '비밀 폴더' }).click();

  await hold.arrived;
  await expect(page.getByRole('group', { name: /PIN/ })).toHaveCount(0);

  hold.release();
  await expect(page.getByRole('heading', { name: 'PIN 입력' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '비밀 폴더를 열 PIN을 정하세요' })).toHaveCount(0);
});
