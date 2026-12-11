import { expect, type Page, test } from '@playwright/test';

// UI-002: 다른 e2e는 설치 안내를 꺼 두므로 여기서만 켠다.
test.use({ storageState: { cookies: [], origins: [] } });

const signal = (page: Page) =>
  page.evaluate(() => dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));

test('ui_002_install_notice ui_006_notice_drop: 안내가 화면 안에 뜨고 뒤 화면을 막지 않는다', {
  tag: '@layout',
}, async ({ page, hasTouch }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  await page.waitForFunction(() => 'onbeforeinstallprompt' in window);
  const notice = page.getByRole('region', { name: hasTouch ? '앱으로 설치' : '휴대폰에 앱으로 설치' });
  if (hasTouch) await expect(notice).toHaveCount(0); // 휴대폰은 설치할 수 있을 때만 뜬다
  await signal(page);
  await expect(notice).toBeVisible();
  await expect(notice.getByRole('button', { name: '설치', exact: true })).toHaveCount(hasTouch ? 1 : 0);

  // 안내가 떠 있어도 탭을 바로 누를 수 있고, 안내는 남는다.
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(notice).toBeInViewport({ ratio: 1 });

  // 알림이 화면 제목을 가리지 않는다.
  const [n, h] = await Promise.all([notice.boundingBox(), page.getByRole('heading', { level: 1 }).boundingBox()]);
  expect((n?.y ?? 0) + (n?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);

  await notice.getByRole('button', { name: '닫기' }).click();
  await expect(notice).toHaveCount(0);
  await page.getByRole('button', { name: '안내 보기' }).click();
  await expect(notice).toBeVisible();
});
