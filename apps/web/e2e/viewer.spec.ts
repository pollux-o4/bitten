import { expect, test } from '@playwright/test';

// gal_001 뷰어: 포커스 이동·가두기, ←/→ 넘기기, 끌어서 넘기기, Esc 닫기(IX-03,04,19)
test('gal_001_viewer 키보드·끌기로 넘기고 Esc로 닫는다', { tag: '@layout' }, async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  for (const n of [1, 2])
    await request.post('/api/jobs', { data: { prompt: `뷰어 ${tag} ${n}`, model: 'z-image-turbo', aspect: '1:1' } });
  await page.goto('/#gallery');
  await expect(page.locator(`img[alt="뷰어 ${tag} 1"]`)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(`img[alt="뷰어 ${tag} 2"]`)).toBeVisible({ timeout: 15_000 });

  const first = page.locator('.photos img').first(); // 첫 항목에는 항상 다음이 있다(2장 이상)
  const name = (await first.getAttribute('alt')) ?? '';
  await page.locator(`img[alt="${name}"]`).first().click(); // 이름으로 다시 찾는다: 다른 워커가 앞에 끼어들 수 있다
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeFocused(); // 창 자체에 초점: 키보드는 바로 받되 닫기 버튼에 테두리가 뜨지 않는다(UI-007)
  await expect(viewer.getByText(/^\d+ \/ \d+$/)).toBeVisible();
  await expect(viewer.locator('.prompt')).toHaveText(name);

  // 다른 워커의 결과가 끼어들 수 있으므로 '바뀌었다'와 '되돌아왔다'로 검증한다.
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.prompt')).not.toHaveText(name);

  const box = await viewer.locator('.stage').boundingBox();
  if (!box) throw new Error('stage 없음');
  const cy = box.y + box.height / 2;
  await page.mouse.move(box.x + 60, cy);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, cy, { steps: 6 });
  await page.mouse.up();
  await expect(viewer.locator('.prompt')).toHaveText(name);

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});
