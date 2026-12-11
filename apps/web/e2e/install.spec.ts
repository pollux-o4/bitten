import { expect, type Page, test } from '@playwright/test';

// UI-002·UI-008: 다른 e2e는 설치 안내를 꺼 두므로 여기서만 켠다.
test.use({ storageState: { cookies: [], origins: [] } });

const signal = (page: Page) =>
  page.evaluate(() => dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));

test('ui_002_install_notice ui_006_notice_drop: 알림이 화면을 가리거나 막지 않는다', { tag: '@layout' }, async ({
  page,
  hasTouch,
}) => {
  await page.goto('/');
  const notice = page.getByRole('region', { name: hasTouch ? '앱으로 설치' : '휴대폰에 앱으로 설치' });
  await expect(notice).toBeVisible();
  await signal(page);
  // 휴대폰은 설치 신호가 오면 바로 설치, PC는 휴대폰 설치 안내.
  await expect(notice.getByRole('button', { name: hasTouch ? '설치' : '안내 보기', exact: true })).toBeVisible();

  const [n, h] = await Promise.all([notice.boundingBox(), page.getByRole('heading', { level: 1 }).boundingBox()]);
  expect((n?.y ?? 0) + (n?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(notice).toBeInViewport({ ratio: 1 });

  await notice.getByRole('button', { name: '닫기' }).click();
  await expect(notice).toHaveCount(0);
});

test('ui_008_steps_flow: 단계를 사람이 확인하며 끝까지 간다', { tag: '@layout' }, async ({ page, hasTouch }) => {
  await page.goto('/#settings');
  const notice = page.getByRole('region', { name: /앱으로 설치/ });
  await notice.getByRole('button', { name: '닫기' }).click();
  await expect(notice).toHaveCount(0);
  await page.getByRole('button', { name: '안내 보기' }).click();
  const sheet = page.locator('section.install');
  await expect(page).toHaveURL(/#install$/);
  await expect(page.getByRole('heading', { level: 1, name: '앱 설치 안내' })).toBeVisible();
  const now = sheet.locator('article'); // 한 번에 한 단계 패널
  await expect(now).toContainText('휴대폰에 Tailscale 설치'); // PC 단계는 가짜 host가 연결됨으로 답한다
  await now.getByRole('button', { name: '설치함' }).click();
  if (hasTouch) {
    // 휴대폰: Tailscale 주소로 다시 열라고 하고, 사람 확인으로는 넘길 수 없다.
    await expect(now).toContainText('Tailscale 주소로 다시 열기');
    await expect(now.getByRole('link', { name: '주소 열기' })).toHaveAttribute(
      'href',
      'https://bitten.example.ts.net/#install',
    );
    await expect(now.getByRole('button', { name: '열었음' })).toHaveCount(0);
  } else {
    await expect(now).toContainText('휴대폰에서 주소 열기');
    await now.getByRole('button', { name: '열었음' }).click();
    await expect(sheet.getByRole('status')).toContainText('휴대폰 준비 완료');
    await expect(sheet.locator('[aria-current="step"]')).toHaveCount(0); // 단계 표시가 모두 끝남
    await sheet.getByRole('button', { name: '완료' }).click();
    await expect(page).toHaveURL(/#settings$/);
    // 끝까지 마친 PC에는 다시 접속해도 알림이 뜨지 않는다.
    await page.reload();
    await expect(page.getByRole('region', { name: /앱으로 설치/ })).toHaveCount(0);
    return;
  }
  // 사람 확인은 기기에 남는다.
  // 사람 확인은 기기에 남고, #install 주소로 바로 열어도 같은 단계에서 이어진다.
  await page.reload();
  await expect(page.locator('section.install article h2')).not.toHaveText('휴대폰에 Tailscale 설치');
});
