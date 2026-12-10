import { expect, test } from '@playwright/test';

// gal_001 점진 로딩: 격자는 썸네일만 받고, 뷰어는 썸네일을 바로 보인 뒤 원본이 풀리면 크로스페이드한다.
test('gal_001_progressive 격자는 썸네일, 뷰어는 썸네일→원본 크로스페이드', async ({ page, request }) => {
  const prompt = `점진 ${test.info().project.name}-${Date.now()}`;
  await request.post('/api/jobs', { data: { prompt, model: 'z-image-turbo', aspect: '1:1' } });

  // 원본(size 없는 /file)만 붙잡아 둔다: 느린 망에서 큰 PNG가 늦게 오는 상황.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const originals: string[] = [];
  await page.route(/\/api\/assets\/[\w-]+\/file$/, async (route) => {
    originals.push(route.request().url());
    await held;
    await route.continue();
  });

  await page.goto('/#gallery');
  const tile = page.locator(`.photos img[alt="${prompt}"]`);
  await expect(tile).toBeVisible({ timeout: 15_000 });
  await expect(tile).toHaveAttribute('src', /\/file\?size=thumb$/);
  expect(originals).toEqual([]); // 격자는 원본을 한 장도 받지 않는다

  await tile.click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  const pic = viewer.getByTestId('viewer-pic');
  // 원본이 오기 전: 썸네일이 보이고, 원본은 투명하게 기다린다.
  await expect(pic.locator('img.pi__ph')).toBeVisible();
  await expect(pic).toHaveAttribute('data-state', 'loading');
  await expect(pic.locator('img.pi__full')).toHaveCSS('opacity', '0');
  await expect.poll(() => originals.length).toBeGreaterThan(0);

  // 원본이 늦게 오면 페이드로 덮는다(캐시처럼 즉시 온 경우만 'instant').
  release();
  await expect(pic).toHaveAttribute('data-state', 'fade');
  await expect(pic.locator('img.pi__full')).toHaveCSS('opacity', '1');
  await expect(pic.locator('img.pi__full')).toHaveAttribute('alt', prompt);

  // 다시 열면 원본이 이미 받아져 있으니 페이드 없이 바로 보인다.
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await tile.click();
  await expect(pic).toHaveAttribute('data-state', 'instant');
});
