import { expect, test } from '@playwright/test';
import { seedJob } from './support/seed-job';

/** 낱장 칸의 사진(더미는 눌러도 뷰어 대신 훑어보기가 열린다) */
const SINGLE = '.pflow [data-cell]:not(:has(.stk)) img:not([aria-hidden])';

// gal_001 뷰어: 포커스 이동·가두기, ←/→ 넘기기, 끌어서 넘기기, Esc 닫기(IX-03,04,19)
test('gal_001_viewer 키보드·끌기로 넘기고 Esc로 닫는다', { tag: '@layout' }, async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  for (const n of [1, 2]) await seedJob(request, `뷰어 ${tag} ${n}`);
  await page.goto('/#gallery');
  await expect(page.locator(`img[alt="뷰어 ${tag} 1"]`)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(`img[alt="뷰어 ${tag} 2"]`)).toBeVisible({ timeout: 15_000 });

  const first = page.locator(SINGLE).first(); // 첫 항목에는 항상 다음이 있다(2장 이상)
  const name = (await first.getAttribute('alt')) ?? '';
  await page.locator(`img[alt="${name}"]`).first().click(); // 이름으로 다시 찾는다: 다른 워커가 앞에 끼어들 수 있다
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeFocused(); // 창 자체에 초점: 키보드는 바로 받되 닫기 버튼에 테두리가 뜨지 않는다(UI-007)
  await expect(viewer.getByText(/^\d+ \/ \d+$/)).toBeVisible();
  await expect(viewer.locator('.prompt')).toHaveText(name);

  // 다른 워커의 결과가 끼어들 수 있으므로 '바뀌었다'와 '되돌아왔다'로 검증한다.
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.prompt')).not.toHaveText(name);
  const moved = (await viewer.locator('.prompt').textContent()) ?? '';

  const box = await viewer.locator('.stage').boundingBox();
  if (!box) throw new Error('stage 없음');
  const cy = box.y + box.height / 2;
  await page.mouse.move(box.x + 60, cy);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, cy, { steps: 6 });
  await page.mouse.up();
  // 끌기가 넘겼는지만 본다: 다른 워커의 새 결과가 앞에 끼면 '이전'이 처음 사진이 아닐 수 있다
  await expect(viewer.locator('.prompt')).not.toHaveText(moved);

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

// gal_001_zoom: 두 번 탭/클릭으로 그 점 확대 → 확대 중 끌면 넘기지 않고 옮김 → 두 손가락 집기 → 다시 두 번 탭으로 복귀
test('gal_001_zoom 두 번 탭·집기로 확대하고 확대 중 끌기는 넘김이 아니다', { tag: '@layout' }, async ({
  page,
  request,
}) => {
  const tag = `zoom-${test.info().project.name}-${Date.now()}`;
  for (const n of [1, 2]) await seedJob(request, `${tag} ${n}`);
  await page.goto('/#gallery');
  const thumb = page.locator(`img[alt="${tag} 1"]`).first();
  await expect(thumb).toBeVisible({ timeout: 15_000 });
  await thumb.click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  const stage = viewer.getByTestId('viewer-stage');
  const pic = viewer.getByTestId('viewer-pic');
  const prompt = await viewer.locator('.prompt').textContent();
  await expect(pic).not.toHaveAttribute('data-flying'); // 여는 전환이 끝난 뒤
  const scale = () => pic.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  const box = await stage.boundingBox();
  if (!box) throw new Error('stage 없음');
  const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // 손가락·마우스 공통: 포인터 이벤트로 두 번 탭
  const tap = (id: number, x: number, y: number) =>
    stage.evaluate(
      (el, p) => {
        const o = { pointerId: p.id, clientX: p.x, clientY: p.y, bubbles: true, isPrimary: true, pointerType: 'touch' };
        el.dispatchEvent(new PointerEvent('pointerdown', o));
        el.dispatchEvent(new PointerEvent('pointerup', o));
      },
      { id, x, y },
    );
  await tap(1, c.x, c.y);
  await tap(1, c.x, c.y);
  await expect.poll(scale).toBeCloseTo(2.5, 1);
  await expect(viewer.locator('.sheet')).toHaveClass(/off/); // 확대하면 정보를 걷는다

  // 확대 중 옆으로 끌어도 다음 사진으로 넘어가지 않는다
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x - 220, c.y, { steps: 6 });
  await page.mouse.up();
  await expect(viewer.locator('.prompt')).toHaveText(prompt ?? '');

  await page.waitForTimeout(300); // 앞 탭과 이어지지 않게
  await tap(2, c.x, c.y);
  await tap(2, c.x, c.y);
  await expect.poll(scale).toBeCloseTo(1, 2);

  // 두 손가락 집기: 간격 100 → 200이면 2배
  await stage.evaluate((el, p) => {
    const ev = (t: string, id: number, x: number) =>
      el.dispatchEvent(
        new PointerEvent(t, { pointerId: id, clientX: x, clientY: p.y, bubbles: true, pointerType: 'touch' }),
      );
    ev('pointerdown', 11, p.x - 50);
    ev('pointerdown', 12, p.x + 50);
    ev('pointermove', 11, p.x - 100);
    ev('pointermove', 12, p.x + 100);
    ev('pointerup', 11, p.x - 100);
    ev('pointerup', 12, p.x + 100);
  }, c);
  await expect.poll(scale).toBeCloseTo(2, 1);

  // 다른 사진으로 가면 확대가 풀린다
  await page.keyboard.press('ArrowRight');
  await expect.poll(scale).toBeCloseTo(1, 2);
});

// gal_001 이름·태그 고치기: 목록이 새로 고쳐져도(새 결과 도착) 열린 고치기 칸이 닫히지 않는다.
test('gal_001_info_edit_stays 목록이 새로 고쳐져도 고치기 칸이 열려 있다', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `고치기 ${tag} 1`);
  await page.goto('/#gallery');
  await page.locator(`img[alt="고치기 ${tag} 1"]`).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '더보기' }).click();
  await viewer.getByRole('menuitem', { name: '이름·태그 수정' }).click();
  const field = viewer.getByRole('textbox', { name: '이름' });
  await expect(field).toBeVisible();
  await seedJob(request, `고치기 ${tag} 2`);
  await expect(page.locator(`img[alt="고치기 ${tag} 2"]`)).toBeAttached({ timeout: 15_000 });
  await expect(field).toBeVisible();
});

// gal_001 도구 넷: 즐겨찾기·공유(또는 내려받기)·더보기·삭제. 더보기는 시트 키를 바꾸지 않고, Esc는 메뉴만 닫는다.
test('gal_001_viewer_more 도구는 넷이고 더보기 메뉴는 시트를 흔들지 않는다', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `더보기 ${tag}`);
  await page.goto('/#gallery');
  await page.locator(`img[alt="더보기 ${tag}"]`).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  const tools = viewer.getByRole('toolbar');
  await expect(tools.locator(':scope > button, :scope > a, :scope > .more > button')).toHaveCount(4);
  const top = async () => Math.round((await viewer.locator('.sheet').boundingBox())?.y ?? 0);
  await expect(page.locator('.viewer')).not.toHaveClass(/opening/); // 고정 대기 대신 여는 전환 끝을 기다린다(부하 시 지연)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const top0 = await top();
  await viewer.getByRole('button', { name: '더보기' }).click();
  const menu = viewer.getByRole('menu');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  expect(Math.abs((await top()) - top0)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('button', { name: '더보기' })).toBeFocused();
});
