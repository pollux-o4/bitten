import { expect, test } from '@playwright/test';
import { expectPromptExposed, openCustomFromGraph, saveCustom } from './steps/custom';
import { expectTab } from './support/nav';

// gen_001 · gal_001 · gal_002: 프롬프트 → 생성(가짜 엔진) → 갤러리 → 뷰어 → 휴지통·되돌리기
// ADR-0005: 홈 생성 = 기본 생성 워크플로(커스텀) 실행. 내장 모델 프리셋은 없다.
const GRAPH = {
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['5', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

test('gen_001_e2e 기본 워크플로로 생성하면 갤러리와 뷰어에 결과가 나온다', { tag: '@layout' }, async ({ page }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  const prompt = `e2e 세라믹 머그 ${tag}`;
  await openCustomFromGraph(page, `t2i-${tag}`, GRAPH);
  // CUS-001: 새 커스텀은 주 프롬프트 한 칸이 이미 골라져 있다.
  await expectPromptExposed(page);
  await saveCustom(page);
  await page.getByRole('textbox', { name: '프롬프트' }).fill(prompt);
  await page.getByRole('button', { name: '실행' }).click();
  // job_002: SSE로 단계 진행이 HUD에 보인다(가짜 엔진은 3단계).
  await expect(
    page
      .getByText(/\/3단계/)
      .locator('visible=true')
      .first(),
  ).toBeVisible({ timeout: 5_000 });
  await expect(page.locator(`img[alt="${prompt}"]`).first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: '갤러리' }).click();
  await expectTab(page, '갤러리');
  await page.locator(`.gal img[alt="${prompt}"]`).first().click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText(prompt)).toBeVisible();

  await viewer.getByRole('button', { name: '즐겨찾기' }).click();
  await expect(viewer.getByRole('button', { name: '즐겨찾기 해제' })).toBeVisible();

  await viewer.getByRole('button', { name: '휴지통으로' }).click();
  // 지우면 뷰어는 다음 사진으로 넘어가거나(사진 앱) 마지막 한 장이면 닫힌다.
  if (await viewer.isVisible()) await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page.locator(`img[alt="${prompt}"]`)).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.locator(`img[alt="${prompt}"]`).first()).toBeVisible();
});
