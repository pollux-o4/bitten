import { expect, type Page, test } from '@playwright/test';

// SHARE-010 댓글 · SHARE-011 메시지 화면 흐름(가짜 host 서클 시나리오, 서버 메모리라 각 테스트가 자기 글만 다루고 지운다).
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;
const story = (page: Page, id: string) =>
  page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);

test('share_010_e2e_comment 상세에서 댓글을 달면 피드 수가 늘고, 내 댓글만 지울 수 있다', async ({ page }) => {
  await story(page, 'app-공통-피드--circle');
  const first = page.locator('article').first();
  await first.getByRole('button', { name: /댓글 2개/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('색감 미쳤다')).toBeVisible();
  const text = `e2e ${Date.now()}`;
  await sheet.getByRole('textbox').fill(text);
  await sheet.getByRole('textbox').press('Enter');
  await expect(sheet.getByText(text)).toBeVisible();
  // 남(방장)의 댓글엔 지우기가 없고, 내 것 둘(시드 1 + 방금 1)에만 있다.
  await expect(sheet.getByRole('button', { name: '삭제' })).toHaveCount(2);
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(first.getByRole('button', { name: /댓글 3개/ })).toBeVisible();

  await first.getByRole('button', { name: /댓글 3개/ }).click();
  await sheet.getByRole('listitem').filter({ hasText: text }).getByRole('button', { name: '삭제' }).click();
  await expect(sheet.getByText(text)).toHaveCount(0);
});

test('share_011_e2e_dm @layout 피드의 메시지에서 대화를 열어 보내고, 프로필에서도 대화로 간다', async ({ page }) => {
  await story(page, 'app-공통-피드--circle');
  await page.getByRole('button', { name: '메시지' }).click();
  await expect(page).toHaveURL(/#gallery\/dm$/);
  await page.getByRole('button', { name: /지수/ }).click();
  const chat = page.getByRole('region', { name: '지수' });
  await expect(chat.getByText('방장도 볼 수 있음')).toBeVisible();
  const text = `e2e ${Date.now()}`;
  const box = chat.getByRole('textbox', { name: '메시지 보내기…' });
  await expect(box).toBeInViewport();
  await box.fill(text);
  await chat.getByRole('button', { name: '보내기' }).click();
  await expect(chat.getByText(text)).toBeVisible();

  // 대화 머리의 사람 → 프로필 → 「메시지」 → 같은 대화.
  await chat.getByRole('button', { name: '지수' }).click();
  await page.getByRole('region', { name: '지수' }).getByRole('button', { name: '메시지' }).click();
  await expect(page.getByText(text)).toBeVisible();
  // 폰 '뒤로'는 한 자리씩: 대화 → 프로필 → 대화 → 목록.
  for (let i = 0; i < 3; i += 1) await page.goBack();
  await expect(page.getByRole('region', { name: '메시지' })).toBeVisible();
});
