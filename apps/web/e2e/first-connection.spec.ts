import { expect, type Page, test } from '@playwright/test';

// HOST-004: 엔진 수(0·1·2)별 설정 화면. 엔진 목록은 host 응답을 가로채 고정한다(가짜 host는 1대).
type Engine = { id: string; label: string };
const health = (list: Engine[]) => ({
  ok: list.length > 0,
  engines: list.map((e) => ({ id: e.id, label: e.label, state: 'up', queue: 0 })),
  ram: { used: 4, total: 32 },
});
const configs = (list: Engine[]) => list.map((e) => ({ ...e, url: `http://127.0.0.1:8188/${e.id}`, managed: true }));

async function openSettings(page: Page, list: Engine[] | undefined) {
  if (list) {
    await page.route('**/api/health', (r) => r.fulfill({ json: health(list) }));
    await page.route('**/api/engines', (r) =>
      r.request().method() === 'GET' ? r.fulfill({ json: configs(list) }) : r.fallback(),
    );
  }
  await page.goto('/#settings');
  await expect(page.getByRole('heading', { name: '설정' })).toBeVisible();
}

const picker = (page: Page) => page.getByRole('radiogroup', { name: '기본 실행 엔진' });

test('host_004_zero_engines_guides_first_connection', async ({ page }) => {
  await openSettings(page, []);
  await expect(page.getByText('ComfyUI 연결 필요')).toBeVisible();
  await expect(page.getByRole('button', { name: '주소로 연결' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ComfyUI가 처음이라면' })).toHaveAttribute('target', '_blank');
  await expect(picker(page)).toHaveCount(0);
  await expect(page.getByText('모델', { exact: true })).toHaveCount(0);
});

test('host_004_one_engine_has_no_picker', async ({ page }) => {
  await openSettings(page, [{ id: 'desk', label: '책상 PC' }]); // 다른 테스트가 실제 host에 잠깐 엔진을 더해도 흔들리지 않게 고정
  await expect(page.getByRole('button', { name: 'ComfyUI 추가' })).toBeVisible();
  await expect(picker(page)).toHaveCount(0);
});

test('host_004_two_engines_show_picker', async ({ page }) => {
  await openSettings(page, [
    { id: 'desk', label: '책상 PC' },
    { id: 'lab', label: '작업실' },
  ]);
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByText('책상 PC')).toBeVisible();
});

test('host_004_no_invented_engine_names', async ({ page }) => {
  await openSettings(page, undefined);
  await expect(page.getByRole('button', { name: 'ComfyUI 추가' })).toBeVisible(); // 엔진 칸이 그려진 뒤 읽는다
  const text = await page.locator('main, body').first().textContent();
  expect(text ?? '').not.toMatch(/\bAMD\b|\bNVIDIA\b|환경변수/);
});

test('host_004_home_without_engines_points_to_settings', async ({ page }) => {
  await page.route('**/api/health', (r) => r.fulfill({ json: health([]) }));
  await page.route('**/api/models', (r) => r.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.getByText('ComfyUI 연결 필요')).toBeVisible();
  await expect(page.getByText('꺼짐', { exact: true })).toHaveCount(0); // 없는 것과 꺼진 것은 다르다
  await page.getByRole('link', { name: 'ComfyUI 연결' }).click();
  await expect(page.getByRole('heading', { name: '설정' })).toBeVisible();
});

/** playwright.config의 가짜 ComfyUI 포트 규칙: 웹 포트 +2. */
const fakeComfyUrl = (baseURL: string) => `http://127.0.0.1:${Number(new URL(baseURL).port) + 2}`;

test('host_004_found_server_connects_real_host', async ({ page, baseURL }) => {
  // 등록은 가로채지 않는다: 실제 host가 가짜 ComfyUI에 연결을 확인하고 저장한다.
  const live = fakeComfyUrl(baseURL ?? '');
  await page.route('**/api/health', (r) => r.fulfill({ json: health([]) }));
  await page.route('**/api/engines/discover', (r) =>
    r.fulfill({ json: [{ url: live, device: 'cuda:0 Example GPU : native' }] }),
  );
  await page.route('**/api/engines', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.fallback()));
  let status = 0;
  page.on('response', (res) => {
    if (res.request().method() === 'POST' && res.url().endsWith('/api/engines')) status = res.status();
  });
  await page.goto('/#settings');
  await expect(page.getByText('이 PC에서 ComfyUI 찾음')).toBeVisible();
  await page.locator('.found').getByRole('button').click();
  try {
    await expect.poll(() => status, { timeout: 10_000 }).toBe(201);
    await expect(page.getByText('이 PC에서 ComfyUI 찾음')).toHaveCount(0);
    await expect(page.locator('.item-url', { hasText: live })).toBeVisible();
  } finally {
    // 공유 host에 엔진을 남기지 않는다.
    const saved: { id: string; url: string }[] = await (await page.request.get('/api/engines')).json();
    for (const e of saved.filter((x) => x.url === live)) await page.request.delete(`/api/engines/${e.id}`);
  }
});

test('host_004_found_server_shows_error_on_failure', async ({ page }) => {
  // 등록 요청은 가로채지 않는다: 실제 host가 응답 없는 주소를 확인하고 422로 거절해야 한다.
  const dead = 'http://127.0.0.1:9';
  await page.route('**/api/health', (r) => r.fulfill({ json: health([]) }));
  await page.route('**/api/engines/discover', (r) => r.fulfill({ json: [{ url: dead, device: 'GPU' }] }));
  await page.route('**/api/engines', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.fallback()));
  await page.goto('/#settings');
  await page.locator('.found').getByRole('button').click();
  const alert = page.locator('.found [role="alert"]');
  await expect(alert).toContainText('연결할 수 없음', { timeout: 10_000 });
  await expect(page.getByText('이 PC에서 ComfyUI 찾음')).toBeVisible();
  await page.unrouteAll();
  const saved = await (await page.request.get('/api/engines')).json();
  expect(saved.some((e: { url: string }) => e.url === dead)).toBe(false);
});

test('host_004_address_form_shows_host_error', async ({ page }) => {
  // 주소 정책(400)과 연결 확인(422) 문구가 실제 host에서 와 주소 폼 안에 보인다.
  await page.route('**/api/health', (r) => r.fulfill({ json: health([]) }));
  await page.route('**/api/engines/discover', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/engines', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.fallback()));
  await page.goto('/#settings');
  await page.getByRole('button', { name: '주소로 연결' }).click();
  // 설정에는 주소 폼이 여럿(엔진·도우미)이라 '이름' 칸이 있는 엔진 폼으로 좁힌다.
  const form = page.locator('form.subform').filter({ has: page.getByLabel('이름', { exact: true }) });
  await form.getByLabel('이름').fill('메타데이터');
  await form.getByLabel('주소').fill('http://169.254.169.254');
  const statusOf = (code: number) =>
    page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/engines') && r.status() === code,
    );
  let res = statusOf(400);
  await form.getByRole('button', { name: '연결', exact: true }).click();
  await res;
  await expect(form.getByRole('alert')).not.toBeEmpty();
  await form.getByLabel('주소').fill('http://127.0.0.1:9');
  res = statusOf(422);
  await form.getByRole('button', { name: '연결', exact: true }).click();
  await res;
  await expect(form.getByRole('alert')).toContainText('연결할 수 없음', { timeout: 10_000 });
  await expect(form).toBeVisible(); // 실패하면 폼과 입력이 그대로 남는다
  await expect(form.getByLabel('주소')).toHaveValue('http://127.0.0.1:9');
});

test('host_004_remove_failure_shown', async ({ page }) => {
  // 목록에만 있는 엔진을 지우면 실제 host가 거절한다: 그 줄 아래에 문구가 보이고 목록은 그대로다.
  await openSettings(page, [{ id: 'ghost', label: '없는 엔진' }]);
  await page.getByRole('button', { name: '없는 엔진 삭제' }).click();
  const row = page.locator('.engine', { hasText: '없는 엔진' });
  // 되돌릴 수 없는 삭제는 그 줄에서 한 번 더 확인한다
  await row.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(row.getByRole('alert')).toBeVisible();
  await expect(row).toBeVisible();
});

test('host_003_summary_drills_into_library', { tag: '@layout' }, async ({ page }) => {
  // 설정은 요약만, 목록은 모델 라이브러리에서. 종류 → 파일, 뒤로는 한 단계 위.
  const GB = 2 ** 30;
  const grain = { kind: 'loras', name: 'style/grain.safetensors', bytes: 0.2 * GB, engines: ['desk'] };
  await page.route('**/api/storage', (r) =>
    r.fulfill({
      json: { disks: [], roots: [], files: 2, bytes: 7.1 * GB, unknown: 0, unreadable: [], truncated: false },
    }),
  );
  await page.route('**/api/model-kinds', (r) =>
    r.fulfill({
      json: [
        { kind: 'checkpoints', files: 1, bytes: 6.9 * GB, unknown: 0 },
        { kind: 'loras', files: 1, bytes: 0.2 * GB, unknown: 0 },
      ],
    }),
  );
  const asked: string[] = [];
  await page.route('**/api/model-files?*', (r) => {
    asked.push(new URL(r.request().url()).search);
    r.fulfill({ json: { items: [grain], dirs: [], total: 1, offset: 0, limit: 50 } });
  });
  await openSettings(page, [{ id: 'desk', label: '책상 PC' }]);
  await expect(page.getByText('2개', { exact: true })).toBeVisible();
  await expect(page.locator('[data-tip*="grain.safetensors"]')).toHaveCount(0); // 설정에는 파일 목록이 없다
  await page.getByRole('button', { name: /모델 라이브러리/ }).click();
  await expect(page.getByRole('heading', { name: '모델 라이브러리' })).toBeVisible();
  await page.getByRole('button', { name: /LoRA/ }).click();
  await expect(page.getByRole('heading', { name: 'LoRA' })).toBeVisible();
  await expect(page.locator('[data-tip*="grain.safetensors"]')).toBeVisible();
  expect(asked.at(-1)).toContain('kind=loras');
  await page.getByRole('button', { name: '종류로' }).click();
  await expect(page.getByRole('heading', { name: '모델 라이브러리' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: '설정' })).toBeVisible();
});

test('host_003_library_search_asks_host', async ({ page }) => {
  // 검색은 host가 한다. 결과가 없으면 그렇게 말한다.
  await page.route('**/api/model-kinds', (r) =>
    r.fulfill({ json: [{ kind: 'loras', files: 1, bytes: 1, unknown: 0 }] }),
  );
  await page.route('**/api/model-files?*', (r) => {
    const q = new URL(r.request().url()).searchParams.get('q');
    const items =
      q === 'detail' ? [{ kind: 'loras', name: 'flux/detail.safetensors', bytes: 2 ** 20, engines: ['desk'] }] : [];
    r.fulfill({ json: { items, dirs: [], total: items.length, offset: 0, limit: 50 } });
  });
  await openSettings(page, [{ id: 'desk', label: '책상 PC' }]);
  await page.goto('/#models');
  const search = page.getByRole('searchbox', { name: '모델 검색' });
  await search.fill('detail');
  await expect(page.locator('[data-tip*="detail.safetensors"]')).toBeVisible();
  await search.fill('없는모델');
  await expect(page.getByRole('status').filter({ hasText: '맞는 파일 없음' })).toBeVisible();
  await page.getByRole('button', { name: '설정으로' }).click(); // 바로 연 주소에서도 앱 안 위 화면으로
  await expect(page.getByRole('heading', { name: '설정' })).toBeVisible();
});
