import { expect, type Page, test } from '@playwright/test';

// UI-002·UI-008: 다른 e2e는 설치 안내를 꺼 두므로 여기서만 켠다.
// e2e 주소는 localhost라 역할은 서버 PC다(배치만 데스크톱·모바일). 다른 기기(노트북·휴대폰) 흐름은 단위 테스트(ui_008_*)·스토리가 맡는다.
test.use({ storageState: { cookies: [], origins: [] } });

const signal = (page: Page) =>
  page.evaluate(() => dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));
const NOTICE = '휴대폰·노트북에서 앱으로';

test('ui_002_install_notice ui_006_notice_drop: 알림이 화면을 가리거나 막지 않는다', { tag: '@layout' }, async ({
  page,
}) => {
  await page.goto('/');
  const notice = page.getByRole('region', { name: NOTICE });
  await expect(notice).toBeVisible();
  await signal(page);
  // 서버 PC는 설치 신호가 와도 다른 기기 연결 안내를 권한다(이 PC 설치는 설정의 칸에서).
  await expect(notice.getByRole('button', { name: '안내 보기', exact: true })).toBeVisible();

  const [n, h] = await Promise.all([notice.boundingBox(), page.getByRole('heading', { level: 1 }).boundingBox()]);
  expect((n?.y ?? 0) + (n?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await expect(notice).toBeInViewport({ ratio: 1 });

  await notice.getByRole('button', { name: '닫기' }).click();
  await expect(notice).toHaveCount(0);
});

test('ui_008_steps_flow: 서버 PC에서 다른 기기 준비를 사람이 확인하며 끝까지 간다', { tag: '@layout' }, async ({
  page,
}) => {
  await page.goto('/#settings/device');
  const notice = page.getByRole('region', { name: NOTICE });
  await notice.getByRole('button', { name: '닫기' }).click();
  await expect(notice).toHaveCount(0);
  await page.getByRole('button', { name: '안내 보기' }).click();
  const sheet = page.locator('section.install');
  await expect(page).toHaveURL(/#install$/);
  await expect(page.getByRole('heading', { level: 1, name: '앱 설치 안내' })).toBeVisible();
  const now = sheet.locator('article'); // 한 번에 한 단계 패널
  await expect(now).toContainText('다른 기기에 Tailscale 설치'); // 서버 PC 단계는 가짜 host가 연결됨으로 답한다
  await now.getByRole('button', { name: '설치함' }).click();
  await expect(now).toContainText('다른 기기에서 주소 열기');
  await now.getByRole('button', { name: '열었음' }).click();
  await expect(sheet.getByRole('status')).toContainText('다른 기기 준비 완료');
  await expect(sheet.locator('[aria-current="step"]')).toHaveCount(0);
  await sheet.getByRole('button', { name: '완료' }).click();
  await expect(page).toHaveURL(/#settings\/device$/);
  // 끝까지 마친 서버 PC에는 다시 접속해도 알림이 뜨지 않는다.
  await page.reload();
  await expect(notice).toHaveCount(0);
});

test('ui_002_update_check: 설정에서 업데이트 확인을 찾아 누를 수 있다', async ({ page }) => {
  await page.goto('/#settings/device');
  const notice = page.getByRole('region', { name: NOTICE });
  await notice.getByRole('button', { name: '닫기' }).click();
  const check = page.getByRole('button', { name: '업데이트 확인' }).first();
  await expect(check).toBeVisible();
  // 개발 서버에는 서비스 워커가 없어 화면을 새로 받는다(같은 자리로 돌아온다).
  await Promise.all([page.waitForEvent('load'), check.click()]);
  await expect(page).toHaveURL(/#settings\/device$/);
  await expect(check).toBeVisible();
});
