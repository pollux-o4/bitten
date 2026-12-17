import { expect, type Page, test } from '@playwright/test';

// SHARE-010 댓글 · SHARE-011 메시지 화면 흐름(가짜 host 서클 시나리오, 서버 메모리라 각 테스트가 자기 글만 다루고 지운다).
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;
const story = (page: Page, id: string) =>
  page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);

test('share_010_e2e_comment 상세에서 댓글을 달면 피드 수가 늘고, 내 댓글만 지울 수 있다', async ({ page }) => {
  await story(page, 'app-공통-피드--circle');
  const first = page.locator('article').first();
  await first.getByRole('button', { name: /댓글 3개/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('색감 미쳤다')).toBeVisible();
  const text = `e2e ${Date.now()}`;
  await sheet.getByRole('textbox').fill(text);
  await sheet.getByRole('textbox').press('Enter');
  await expect(sheet.getByText(text)).toBeVisible();
  // 남(방장)의 댓글엔 지우기가 없고, 내 것 둘(시드 1 + 방금 1)에만 있다.
  await expect(sheet.getByRole('button', { name: '삭제' })).toHaveCount(2);
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(first.getByRole('button', { name: /댓글 4개/ })).toBeVisible();

  await first.getByRole('button', { name: /댓글 4개/ }).click();
  await sheet.getByRole('listitem').filter({ hasText: text }).getByRole('button', { name: '삭제' }).click();
  await expect(sheet.getByText(text)).toHaveCount(0);
});

test('share_011_e2e_dm @layout 피드의 메시지에서 대화를 열어 봉해 보내고(host로 평문이 가지 않음), 안전 번호를 보고, 프로필에서도 대화로 간다', async ({
  page,
}) => {
  await story(page, 'app-공통-피드--circle');
  await page.getByRole('button', { name: '메시지' }).click();
  await expect(page).toHaveURL(/\/gallery\/messages$/);
  await page.getByRole('button', { name: /지수/ }).click();
  const chat = page.getByRole('region', { name: '지수' });
  await expect(chat.getByText('노을 사진 프롬프트 알려줘')).toBeVisible();
  await expect(chat.getByText('종단간 암호화 · 방장도 못 봄')).toBeAttached();
  const text = `e2e ${Date.now()}`;
  const box = chat.getByRole('textbox', { name: '메시지 보내기…' });
  await expect(box).toBeInViewport();
  await box.fill(text);
  const posted = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/messages/'));
  await chat.getByRole('button', { name: '보내기' }).click();
  const body = (await posted).postData() ?? '';
  expect(body).toContain('envelopes');
  expect(body).not.toContain(text);
  await expect(chat.getByText(text)).toBeVisible();

  await chat.getByRole('button', { name: '안전 번호' }).click();
  await expect(page.getByRole('dialog').getByText(/^\d{5}$/)).toHaveCount(12);
  await page.getByRole('button', { name: '대조함' }).click();

  // 대화 머리의 사람 → 프로필 → 「메시지」 → 같은 대화.
  await chat.getByRole('button', { name: '지수' }).click();
  await page.getByRole('region', { name: '지수' }).getByRole('button', { name: '메시지' }).click();
  await expect(page.getByText(text)).toBeVisible();
  // 폰 '뒤로'는 한 자리씩: 대화 → 프로필 → 대화 → 목록.
  for (let i = 0; i < 3; i += 1) await page.goBack();
  await expect(page.getByRole('region', { name: '메시지' })).toBeVisible();
});

test('share_011_e2e_find 받은편지함 검색으로 대화가 없는 사람도 찾아 새 대화를 연다', async ({ page }) => {
  await story(page, 'app-공통-메시지--inbox');
  await page.getByRole('searchbox', { name: '이름 검색' }).fill('하린');
  await expect(page.getByRole('button', { name: /지수/ })).toHaveCount(0);
  await page.getByRole('button', { name: /하린.*새 대화 시작/ }).click();
  await expect(page).toHaveURL(/\/gallery\/messages\/a-/);
  // 하린은 아직 메시지 열쇠가 없다: 보내기가 막히고 이유를 알린다.
  await expect(page.getByText('상대에게 아직 메시지 열쇠가 없음', { exact: false })).toBeVisible();
});

test('share_011_e2e_suggest @layout 빈 받은편지함도 대화 없는 사람을 보이고 방장이 맨 앞이다', async ({ page }) => {
  await story(page, 'app-공통-메시지--empty');
  const fresh = page.getByRole('button', { name: /새 대화 시작/ });
  await expect(fresh.first()).toHaveAccessibleName(/방장/);
  await fresh.first().click();
  await expect(page).toHaveURL(/\/gallery\/messages\/host/);
});

test('share_011_e2e_dock @layout 피드 하단 막대: 메시지는 받은편지함으로, 나는 내 프로필로 가고 대화에선 비켜난다', async ({
  page,
}) => {
  // 아래 막대는 좁은 화면 것(넓은 화면은 머리 단추).
  test.skip(test.info().project.name !== 'mobile');
  await story(page, 'app-공통-피드--circle');
  const dock = page.getByRole('navigation', { name: '피드 메뉴' });
  // 안 읽음 수는 서버 메모리를 같이 쓰는 다른 검사(대화 열기)에 따라 달라 이름만 본다.
  await expect(dock.getByRole('button', { name: /메시지/ })).toBeVisible();
  await dock.getByRole('button', { name: '나', exact: true }).click();
  await expect(page).toHaveURL(/\/gallery\/authors\/a-/);
  await page.goBack();
  await dock.getByRole('button', { name: /메시지/ }).click();
  await expect(page.getByRole('region', { name: '메시지' })).toBeVisible();
  await expect(dock).toBeVisible();
  // 대화 화면은 전체 화면이라 하단 막대가 비켜난다(받은편지함은 막대 유지).
  await page.getByRole('button', { name: /지수/ }).click();
  await expect(page.getByRole('region', { name: '지수' })).toBeVisible();
  await expect(dock).toBeHidden();
});

test('share_012_e2e_activity 하트가 host로 가고, 활동에서 남이 남긴 댓글을 눌러 그 그림으로 간다', async ({ page }) => {
  await story(page, 'app-공통-피드--circle');
  const like = page.getByRole('button', { name: '하트', exact: true }).first();
  const sent = page.waitForRequest((r) => r.method() === 'PUT' && /\/gallery\/c1\/like$/.test(r.url()));
  await like.click();
  await sent;
  await expect(like).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: '활동' }).click();
  const rows = page.getByRole('region', { name: '활동' }).getByRole('button', { name: /지수|방장/ });
  await expect(rows).toHaveCount(3);
  await rows.filter({ hasText: '댓글:' }).click();
  await expect(page.getByRole('dialog').getByText('이 노을 어디서 찍었어?', { exact: false })).toBeVisible();
});
