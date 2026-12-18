import { expect, test } from '@playwright/test';
import { SCENARIOS, type Scenario, seedGallery, takeShift, watchShift } from './support/gallery-seeds';
import { layoutFaults } from './support/layout-probe';

/** 낱장 칸의 사진(더미는 눌러도 뷰어 대신 훑어보기가 열린다) */
const SINGLE = '.pflow [data-cell]:not(:has(.stk)) img:not([aria-hidden])';

// GAL-001 · UI-007: 극한 목록에서도 갤러리·살짝 보기가 깨지거나 흔들리지 않는다.
const SHIFT_MAX = 0.001;

for (const scenario of Object.keys(SCENARIOS) as Scenario[])
  test(`gal_001_extreme ${scenario}`, { tag: '@layout' }, async ({ page }) => {
    await watchShift(page);
    await seedGallery(page, scenario);
    await page.goto('/#gallery');
    await expect(page.locator('[aria-current="page"]')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await layoutFaults(page)).toEqual([]);
    expect(await takeShift(page)).toBeLessThan(SHIFT_MAX);

    const stack = page.locator('.stk').first();
    if (!(await stack.count())) return;
    await stack.click();
    const cards = page.locator('.peek__card');
    await expect(cards.first()).toBeVisible();
    for (const el of [...(await cards.all()), page.locator('.peek__act')])
      await expect(el).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(cards).toHaveCount(0);
  });

test('gal_001_filter_tabs_do_not_shift_header', { tag: '@layout' }, async ({ page }) => {
  await seedGallery(page, 'many');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  const head = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.gal .head h1, .gal .head [role="radio"], .gal .head .head-end > *')].map((e) => {
        const r = e.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`;
      }),
    );
  const first = await head();
  for (const name of ['즐겨찾기', '휴지통', '전체']) {
    await page.getByRole('radio', { name }).click();
    expect(await head(), name).toEqual(first);
  }
});

// GAL-001 성능 계약(프레임 수치 대신 결정적인 구조로 잰다): 칸 수는 장 수가 아닌 화면에 비례하고,
// 밀도를 바꿔도 보던 칸이 제자리에 남는다(흔들림 0).
test('gal_001_window 많은 목록도 화면 근처 칸만 그리고 밀도 변경에 보던 칸이 고정된다', async ({ page }) => {
  await seedGallery(page, 'many');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  const cells = page.locator('[data-cell]');
  await expect(cells.first()).toBeVisible();
  expect(await cells.count()).toBeLessThan(200); // 400장 중 일부만

  await page.mouse.wheel(0, 2400);
  await page.waitForTimeout(300);
  const probe = () =>
    page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('[data-cell]')].find(
        (c) => c.getBoundingClientRect().top >= 80,
      );
      return el ? { id: el.dataset.cell, top: el.getBoundingClientRect().top } : null;
    });
  const before = await probe();
  expect(before).not.toBeNull();
  await page.keyboard.press('-');
  await page.waitForTimeout(800); // 이음 전환이 끝난 뒤
  const after = await page.evaluate(
    (id) => document.querySelector<HTMLElement>(`[data-cell="${CSS.escape(id ?? '')}"]`)?.getBoundingClientRect().top,
    before?.id,
  );
  expect(Math.abs((after ?? 1e9) - (before?.top ?? 0))).toBeLessThan(2 * 140); // 한 줄 안에 남는다
});

// GAL-001 · UI-007: 워크플로 JSON 통째 프롬프트·극단 비율도 뷰어 시트가 사진과 버튼을 덮지 않는다.
test('gal_001_viewer_extreme 긴 프롬프트는 접히고 펼쳐도 시트 안에서만 스크롤한다', { tag: '@layout' }, async ({
  page,
}) => {
  await seedGallery(page, 'workflowPrompt');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  await page.locator(SINGLE).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  const vh = page.viewportSize()?.height ?? 800;
  const sheet = viewer.locator('.sheet');
  const prompt = viewer.getByTestId('viewer-prompt');
  const check = async () => {
    expect(await layoutFaults(page)).toEqual([]);
    expect((await sheet.boundingBox())?.height ?? vh).toBeLessThan(vh * 0.75);
    await expect(viewer.locator('.reuse')).toBeInViewport({ ratio: 1 });
    // 사진은 시트에 밀려 사라지지 않는다: 긴 변이 무대를 채운다(화면 높이의 30% 이상, 16:1 파노라마는 짧은 변이 작은 게 맞다).
    const side = async () => {
      const b = await viewer.getByTestId('viewer-pic').boundingBox(); // 날아오는 전환이 끝날 때까지 기다린다
      return Math.max(b?.width ?? 0, b?.height ?? 0);
    };
    await expect.poll(side).toBeGreaterThan(vh * 0.3);
  };
  await check();
  const more = viewer.getByRole('button', { name: '펼치기' });
  await more.click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // 눌러 둔 초점 테두리는 검사 대상 밖
  await expect(viewer.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true');
  expect(await prompt.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await check();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByRole('button', { name: '접기' })).toHaveCount(0); // 넘기면 다시 접힌다
  await check();
});

test('gal_001_home_extreme 홈 최근 칸도 극한 값에서 깨지지 않는다', { tag: '@layout' }, async ({ page }) => {
  await seedGallery(page, 'workflowPrompt');
  await page.goto('/#home');
  await page.waitForLoadState('networkidle');
  expect(await layoutFaults(page)).toEqual([]);
});

// GAL-001 · UI-006: 탭(정보 숨김)·넘기기는 사진 자리를 바꾸지 않고, 펼치기는 높이를 점진적으로 바꾼다(뚝 바뀌지 않음).
test('gal_001_viewer_steady 탭·넘기기·펼치기에 사진이 덜컹이지 않는다', { tag: '@layout' }, async ({ page }) => {
  await seedGallery(page, 'mixedPrompt');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  await page.locator(SINGLE).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  const pic = viewer.getByTestId('viewer-pic');
  const rect = async () => {
    const b = await pic.boundingBox();
    return [b?.x ?? 0, b?.y ?? 0, b?.width ?? 0, b?.height ?? 0];
  };
  /** 반올림 차이(1px)는 흔들림이 아니다. */
  const same = async (label: string) => {
    for (const [i, v] of (await rect()).entries()) expect(Math.abs(v - (home[i] ?? 0)), label).toBeLessThanOrEqual(2);
  };
  // 날아오는 첫 전환이 끝난 자리에서 잰다: 고정 대기는 부하 시 전환 시작 전 썸네일 자리를 잡으므로 끝 신호를 기다린다
  await expect(page.locator('.viewer')).not.toHaveClass(/opening/);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const home = await rect();
  const sheetTop = async () => Math.round((await viewer.locator('.sheet').boundingBox())?.y ?? 0);
  const top0 = await sheetTop();

  const stage = await viewer.locator('.stage').boundingBox();
  if (!stage) throw new Error('stage 없음');
  await page.mouse.click(stage.x + stage.width / 2, stage.y + 20); // 탭 = 정보 숨김
  await expect(viewer.locator('.sheet')).toHaveCSS('opacity', '0');
  await same('탭');
  await page.mouse.click(stage.x + stage.width / 2, stage.y + 20);
  await expect(viewer.locator('.sheet')).toHaveCSS('opacity', '1');

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  expect(Math.abs((await sheetTop()) - top0), '넘김').toBeLessThanOrEqual(2);
  await same('넘김');

  // 펼치기(넘긴 둘째 사진 = 긴 프롬프트): 첫 프레임에 끝 높이로 뛰지 않는다(전환 중 중간값이 있다).
  const prompt = viewer.getByTestId('viewer-prompt');
  const h0 = (await prompt.boundingBox())?.height ?? 0;
  const samples = await page.evaluate(async () => {
    const el = document.querySelector('[data-testid="viewer-prompt"]') as HTMLElement;
    (document.querySelector('.more-text') as HTMLElement).click(); // 펼치기(더보기 메뉴와 다름)
    const out: number[] = [];
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      out.push(el.getBoundingClientRect().height);
    }
    return out;
  });
  const end = samples.at(-1) ?? 0;
  expect(end).toBeGreaterThan(h0 + 20);
  expect(samples.some((h) => h > h0 + 2 && h < end - 2)).toBe(true);
});

// GAL-001 9: 줄은 화면 폭을 채우고(마지막 줄 제외) 칸은 사진 비율을 지킨다.
test('gal_001_justified 줄이 폭을 채우고 칸이 사진 비율을 지킨다', { tag: '@layout' }, async ({ page }) => {
  await seedGallery(page, 'many');
  await page.goto('/#gallery');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-cell]').first()).toBeVisible();
  const rows = await page.evaluate(() => {
    const box = document.querySelector('.pgrp__cells');
    if (!box) return [];
    const width = box.getBoundingClientRect().width;
    const byTop = new Map<number, DOMRect[]>();
    for (const c of box.querySelectorAll<HTMLElement>(':scope > [data-cell]')) {
      const r = c.getBoundingClientRect();
      const key = Math.round(r.top);
      byTop.set(key, [...(byTop.get(key) ?? []), r]);
    }
    const tops = [...byTop.keys()].sort((a, b) => a - b).slice(0, -1); // 마지막 줄은 늘이지 않는다
    return tops.map((t) => {
      const cells = byTop.get(t) ?? [];
      const right = Math.max(...cells.map((r) => r.right));
      const left = Math.min(...cells.map((r) => r.left));
      return { fill: (right - left) / width, heights: new Set(cells.map((r) => Math.round(r.height))).size };
    });
  });
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.fill).toBeGreaterThan(0.99); // 폭을 채운다
    expect(r.heights).toBe(1); // 한 줄은 같은 높이
  }
});
