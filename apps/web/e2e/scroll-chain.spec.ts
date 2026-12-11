import { expect, test } from '@playwright/test';

// UI-003 스크롤 사슬: 바깥 세로 칸 안의 접힌 긴 프롬프트 위에서 휠을 굴려도 바깥 칸이 내려간다.
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;

test('ui_003_e2e_scroll_chain 접힌 칸의 휠은 바깥 패널로, 펼친 칸은 안쪽 먼저 내린다', async ({ page }) => {
  await page.goto(`${STORYBOOK}/iframe.html?id=components-control-input--prompt&viewMode=story`);
  const well = page.getByRole('textbox', { name: '긴 프롬프트' });
  await expect(page.getByRole('button', { name: '펼치기' })).toBeVisible();
  // 스토리를 시트 본문과 같은 바깥 세로 칸(b-scroll-y) 안에 넣는다.
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('#storybook-root');
    if (!root) throw new Error('no root');
    root.classList.add('b-scroll-y');
    root.style.height = '360px';
    root.append(Object.assign(document.createElement('div'), { style: 'height:1500px' }));
  });
  const box = await well.boundingBox();
  if (!box) throw new Error('well not drawn');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);
  const outer = page.locator('#storybook-root');
  await expect.poll(() => outer.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  // 펼치면 안쪽 글이 먼저 내려간다.
  await outer.evaluate((e) => e.scrollTo({ top: 0 }));
  await page.getByRole('button', { name: '펼치기' }).click();
  await page.mouse.move(box.x + box.width / 2, box.y + 40);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => well.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
});
