import { expect, type Page, test } from '@playwright/test';

// NOTI-002·NOTI-003 e2e: 실제 빌드(서비스 워커 포함) + 실제 host. 브라우저 회사 푸시 서버만 가짜로 둔다.
test.use({ serviceWorkers: 'allow', permissions: ['notifications'] });

/** 권한 창·PushManager.subscribe는 브라우저 몫(headless는 권한을 늘 거부, 구독은 브라우저 회사 서버에 닿음): 같은 모양의 가짜로 바꾼다. */
const fakePushService = (page: Page) =>
  page.addInitScript(() => {
    let sub: unknown = null;
    const made = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/e2e',
      toJSON: () => ({ endpoint: made.endpoint, keys: { p256dh: 'BBBB', auth: 'AAAA' } }),
      unsubscribe: async () => {
        sub = null;
        return true;
      },
    };
    PushManager.prototype.subscribe = async () => {
      sub = made;
      return made as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async () => sub as PushSubscription | null;
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    Notification.requestPermission = async () => 'granted';
  });

test('noti_002_e2e_settings: 설정에서 켜면 host에 구독이 등록되고 종류를 바꾸면 다시 맞춘다', async ({ page }) => {
  await fakePushService(page);
  await page.goto('/#settings/notify');
  const master = page.getByRole('switch', { name: '이 기기로 알림' });
  await expect(master).toHaveAttribute('aria-checked', 'false');
  const saved = page.waitForRequest((r) => r.url().endsWith('/api/push/subscriptions') && r.method() === 'POST');
  await master.click();
  expect((await saved).postDataJSON().kinds).toContain('like');
  await expect(master).toHaveAttribute('aria-checked', 'true');

  const resaved = page.waitForResponse((r) => r.url().endsWith('/api/push/subscriptions') && r.ok());
  await page.getByRole('switch', { name: '내 그림 반응(좋아요)' }).click();
  expect((await (await resaved).request().postDataJSON()).kinds).not.toContain('like');
});

test('noti_003_e2e_visible_push: 앱이 보이는 동안 온 푸시는 앱 안 알림이 되고 「보기」로 그 화면에 간다', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) =>
    cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
      const reg = e.registrations.find((r) => !r.isDeleted);
      if (reg) resolve(reg.registrationId);
    }),
  );
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(page.url()).origin,
    registrationId: await registered,
    data: JSON.stringify({ v: 1, kind: 'job.done', ref: 'e2e-job', at: Date.now() }),
  });
  const toast = page.getByRole('status').filter({ hasText: '생성 완료' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: '보기' }).click();
  await expect(page).toHaveURL(/\/gallery$/);
});
