import { expect, test } from '@playwright/test';

// lic_001·rep_001: 설정 › 이용 등급이 등급을 보이고, 설정 › 개인정보의 오류 보고 동의는 켜기 전 꺼짐이며 켜면 host에 저장된다.
test('rep_001_consent_off_until_turned_on', async ({ page, request }) => {
  await request.put('/api/plan', { data: { reportConsent: 'denied' } });
  await page.goto('/#settings/plan');
  await expect(page.locator('p').getByText(/^(무료|Pro 체험 중 · \d+일 남음|Pro)$/)).toBeVisible();
  await page.goto('/#settings/privacy');
  const toggle = page.getByRole('switch', { name: '오류 보고 보내기' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect.poll(async () => (await (await request.get('/api/plan')).json()).reportConsent).toBe('granted');
  await request.put('/api/plan', { data: { reportConsent: 'denied' } });
});
