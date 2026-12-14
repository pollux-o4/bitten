import { expect, type Page, test } from '@playwright/test';
import { type Motion, motionDuring, recordMotion } from './support/motion';
import { seedJob } from './support/seed-job';

// UI-006: 표의 움직임이 실제 동작에서 브라우저에 의해 시작되는지 잰다(선언만 보는 정적 검사의 빈칸).
// 판정은 "그 요소의 그 속성·애니메이션이 시작됐다" 하나로 통일한다(Strategy: 줄마다 계기와 기대만 다르다).
type Want = { cls: RegExp; prop?: string; name?: RegExp; pseudo?: string };
const hit = (m: Motion[], w: Want) =>
  m.some(
    (x) =>
      w.cls.test(x.cls) &&
      (w.prop === undefined || x.prop === w.prop) &&
      (w.name === undefined || w.name.test(x.name)) &&
      (w.pseudo === undefined || x.pseudo.startsWith(w.pseudo)),
  );
async function expectMotion(page: Page, act: () => Promise<unknown>, ...wants: Want[]) {
  const m = await motionDuring(page, act);
  for (const w of wants)
    expect(hit(m, w), `${JSON.stringify(w, (_, v) => (v instanceof RegExp ? String(v) : v))}`).toBe(true);
}
const tpl = (title: string, extra: object) => ({ path: `${title}.json`, title, state: 'new', models: [], ...extra });
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };

test.beforeEach(async ({ page }) => {
  await recordMotion(page);
});

test('ui_006_view_swap ui_006_grid_enter 탭을 옮기면 화면이 바뀌어 들어오고 격자가 차례로 뜬다', async ({ page }) => {
  // 설정 첫 화면은 행 목록(칸 격자 없음)이라 칸 격자가 있는 홈으로 옮겨 본다.
  await page.goto('/#gallery');
  await page.waitForTimeout(600);
  await expectMotion(
    page,
    () => page.getByRole('button', { name: '홈' }).first().click(),
    { cls: /v-view-leave-active/, prop: 'opacity' },
    { cls: /v-view-enter-active/, prop: 'transform' },
    { cls: /b-tile/, name: /^b-in$/ },
  );
});

test('ui_006_toggle ui_006_indicator ui_006_disclosure 토글 손잡이·세그먼트 표시줄·펼침 화살표가 움직인다', async ({
  page,
}) => {
  await page.goto('/#settings/privacy');
  await page.waitForTimeout(600);
  await expectMotion(page, () => page.getByRole('switch', { name: '오류 보고 보내기' }).click(), {
    cls: /track/,
    prop: 'transform',
    pseudo: '::after',
  });
  await page.goto('/#settings/plan');
  // 공유 host라 이전 값이 남는다: 지금 고르지 않은 값을 골랐다가 되돌린다.
  const tier = page.getByRole('radiogroup', { name: '다른 등급으로 미리 보기' });
  const was = tier.locator('[aria-checked="true"]');
  const before = await was.textContent();
  await expectMotion(page, () => tier.locator('[aria-checked="false"]').first().click(), {
    cls: /seg__thumb/,
    prop: 'transform',
  });
  await tier.getByRole('radio', { name: before ?? '' }).click();
  await page.goto('/#settings/assist');
  await expectMotion(page, () => page.locator('.dc__title').first().click(), { cls: /dc__chev/, prop: 'transform' });
  // 좁은 화면의 아래 탭 바도 같은 표시줄 이동을 쓴다.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(400);
  await expectMotion(page, () => page.getByRole('button', { name: '갤러리' }).last().click(), {
    cls: /^span pill/,
    prop: 'transform',
  });
});

test('ui_006_theme_fade 테마를 바꾸면 화면 전체가 한 번에 교차 페이드한다', async ({ page }) => {
  await page.goto('/#settings/look');
  await page.waitForTimeout(600);
  await expectMotion(
    page,
    () => page.getByRole('radiogroup', { name: '화면 테마' }).getByRole('radio').nth(2).click(),
    { cls: /theming/, name: /view-transition-fade-in/, pseudo: '::view-transition-new' },
  );
});

test('ui_006_press ui_006_viewer_zoom ui_006_toast_rise 칸을 누르면 줄고, 뷰어가 열리고, 알림이 올라온다', async ({
  page,
  request,
}) => {
  const tag = `움직임 ${test.info().project.name}-${Date.now()}`;
  await seedJob(request, tag);
  await page.goto('/#gallery');
  const img = page.locator(`img[alt="${tag}"]`).first();
  await expect(img).toBeVisible({ timeout: 15_000 });
  await expectMotion(
    page,
    () => img.click(),
    { cls: /b-tile .*interactive/, prop: 'transform' },
    { cls: /v-zoom-enter-active/ },
  );
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expectMotion(page, () => viewer.getByRole('button', { name: '휴지통으로' }).click(), {
    cls: /toast .*v-rise-enter-active/,
    prop: 'transform',
  });
});

test('ui_006_generating 생성 중 칸은 빛 고리가 돈다', async ({ page, request }) => {
  // 이 작업은 화면에서 계속 진행 중으로 붙잡는다: 진행 스트림도, 다른 테스트의 그림 알림 뒤 다시 읽는 목록도.
  // 그러지 않으면 가짜 엔진이 끝낸 결과가 먼저 와 고리가 사라져 측정이 흔들린다.
  const prompt = `생성 중 ${Date.now()}`;
  await page.route('**/api/jobs/*/events', () => {});
  await page.route('**/api/jobs', async (route) => {
    const res = await route.fetch();
    const jobs = (await res.json()) as { prompt?: string; status: string }[];
    const held = jobs.map((j) => (j.prompt === prompt ? { ...j, status: 'running', progress: 0.3 } : j));
    await route.fulfill({ response: res, json: held });
  });
  await page.goto('/#home');
  await page.waitForTimeout(600);
  await expectMotion(page, () => seedJob(request, prompt), { cls: /mt__ring|mt__sheen/, name: /mt-/ });
});

test('ui_006_palette ui_006_ink_list 분류 팔레트와 필터 목록이 고른 표시를 그린다', async ({ page }) => {
  await page.route('**/api/engines/*/official', (route) =>
    route.fulfill({
      json: [
        tpl('Flux Edit', { kind: 'image', tags: ['Image Edit'], families: ['FLUX'] }),
        tpl('Wan Video', { kind: 'video', tags: ['Text to Video'], families: ['Wan'] }),
      ],
    }),
  );
  await page.goto('/#workflow/templates');
  await page.waitForTimeout(600);
  await expectMotion(
    page,
    () => page.getByRole('group', { name: '분류' }).getByRole('button', { name: /^영상/ }).click(),
    { cls: /stone/, prop: 'opacity' },
    { cls: /^path/, name: /^b-ink$/ },
  );
  await page.getByRole('button', { name: /^정렬과 필터/ }).click();
  const sheet = page.getByRole('dialog', { name: '정렬과 필터' });
  await expectMotion(
    page,
    () => sheet.getByRole('button', { name: /^Wan/ }).click(),
    { cls: /ink/, prop: 'background-color' },
    { cls: /^path/, name: /^b-ink$/ },
  );
});

test('ui_006_tile_add 복제한 항목은 목록에 떠올라 들어온다', async ({ page }) => {
  const name = `mv-${test.info().project.name}-${Date.now()}`;
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(UI)) });
  await page.getByRole('button', { name: '목록으로' }).click();
  await page.getByRole('button', { name: `${name} 관리`, exact: true }).click();
  await expectMotion(page, () => page.getByRole('button', { name: '복제', exact: true }).click(), {
    cls: /v-tile-enter-active/,
    prop: 'transform',
  });
});
