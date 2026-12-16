import { expect, test } from '@playwright/test';

// share_013_e2e (SHARE-013, 실제 host): 방장이 채널을 만들고, 글 + 첨부 2개 게시물을 그 채널로 올리고, 칩으로 거른다.
// 한도·권한·중복은 host SHARE-013.feature가 맡는다. 함께 쓰기 켜기는 공유 host 전체를 바꾸므로 @global.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('share_013_e2e_post 채널을 만들고 글과 첨부 여럿을 그 채널로 올리면 채널 칩으로 걸러 보인다', {
  tag: '@global',
}, async ({ page, request }) => {
  expect((await request.put('/api/share/enabled', { data: { enabled: true } })).ok()).toBe(true);
  const tag = `${Date.now()}`;
  const channel = `e2e${tag.slice(-6)}`;
  const body = `첫 게시물 ${tag}`;
  try {
    await page.goto('/#gallery');
    await page.getByRole('radio', { name: '피드' }).click();

    await page.getByRole('button', { name: '채널 관리' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('textbox', { name: '이름' }).fill(channel);
    await sheet.getByRole('button', { name: '만들기' }).click();
    await expect(sheet.getByText(channel)).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: '올리기' }).first().click();
    const composer = page.getByRole('dialog');
    await composer.getByRole('textbox', { name: '본문' }).fill(body);
    await composer.locator('input[type=file]').setInputFiles([
      { name: 'a.png', mimeType: 'image/png', buffer: PNG },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') },
    ]);
    await expect(composer.getByText('첨부 2/10개')).toBeVisible();
    await composer
      .getByRole('group', { name: '채널' })
      .getByRole('button', { name: `#${channel}` })
      .click();
    await composer.getByRole('checkbox', { name: /동의/ }).check();
    const sent = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/share\/gallery$/.test(r.url()));
    await composer.getByRole('button', { name: '올리기' }).click();
    expect((await sent).status()).toBe(201);

    const post = page.locator('article').filter({ hasText: body });
    await expect(post).toBeVisible();
    await expect(post.getByText('notes.txt')).toBeVisible();
    await expect(post.getByText(`#${channel}`)).toBeVisible();

    await page
      .getByRole('group', { name: '채널로 거르기' })
      .getByRole('button', { name: `#${channel}` })
      .click();
    await expect(post).toBeVisible();
  } finally {
    await request.put('/api/share/enabled', { data: { enabled: false } });
  }
});
