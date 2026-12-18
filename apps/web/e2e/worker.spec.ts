import { expect, test } from '@playwright/test';

// HOST-006: Colab 노트북이 낸 일꾼 코드 붙여넣기 → 등록 → 자원 화면·상단 알림에 일꾼 표시.
// 등록·상태는 가로챈다(일꾼 주소는 터널이라 실제 host가 확인할 수 없다). 코드는 노트북과 같은 꼴로 만든다.
const TOKEN = 'rw-secret-token-123';
const URL_ = 'https://quiet-river.example.dev';

test('host_006_worker_code_registers_and_shows_worker', async ({ page }) => {
  const endsAt = Date.now() + 10 * 60_000;
  const code = `bw1.${Buffer.from(JSON.stringify({ u: URL_, t: TOKEN, e: endsAt })).toString('base64url')}`;
  let posted: Record<string, unknown> | undefined;
  const engine = { id: 'eng-w1', label: 'Colab 일꾼', url: URL_, role: 'worker' };
  const engines = () => (posted ? [engine] : []);
  await page.route('**/api/health', (r) =>
    r.fulfill({
      json: {
        ok: !!posted,
        engines: engines().map((e) => ({ id: e.id, label: e.label, role: 'worker', endsAt, state: 'up', queue: 0 })),
      },
    }),
  );
  await page.route('**/api/engines/candidates', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/engines', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: engines() });
    posted = r.request().postDataJSON();
    return r.fulfill({ status: 201, json: engine });
  });

  await page.goto('/#settings/engine');
  await page.getByRole('button', { name: '주소로 연결' }).click();
  const form = page.locator('form.subform').filter({ has: page.getByPlaceholder('예: 작업실 PC') });
  await form.getByRole('radio', { name: 'Colab 일꾼' }).click();
  await form.getByLabel('일꾼 코드').fill(code);
  await expect(form.getByText('코드 읽음')).toBeVisible();
  await expect(form.getByLabel('주소')).toHaveValue(URL_);
  await expect(form.getByLabel('접속 키')).toHaveAttribute('type', 'password');
  await form.getByRole('button', { name: '연결', exact: true }).click();

  await expect.poll(() => posted).toEqual({ label: 'Colab 일꾼', url: URL_, role: 'worker', token: TOKEN, endsAt });
  const tile = page.getByRole('region', { name: 'Colab 일꾼' });
  await expect(tile.getByText('일꾼 · 단계 분산 전용')).toBeVisible();
  await expect(tile.getByText('10분 뒤 꺼짐')).toBeVisible();
  await expect(page.getByText('Colab 일꾼이 10분 뒤 꺼짐')).toBeVisible();
  expect(await page.content()).not.toContain(TOKEN); // 접속 키는 등록 뒤 어디에도 남지 않는다
});
