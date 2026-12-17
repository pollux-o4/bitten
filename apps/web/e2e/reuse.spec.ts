import { expect, test } from '@playwright/test';
import { openCustomFromGraph, saveCustom, setSlotMode } from './steps/custom';
import { expectTab } from './support/nav';
import { seedJob } from './support/seed-job';

const GRAPH = {
  '1': { class_type: 'LoadImage', inputs: { image: 'source.png' } },
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

// gal_004: 갤러리 상세 '입력으로 쓰기' → 편집(커스텀) 화면 입력에 그 사진이 표시된다.
test('gal_004_e2e 갤러리 상세에서 입력으로 쓰기를 누르면 편집 화면 입력에 그 사진이 표시된다', async ({
  page,
  request,
}) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  const wfName = `reuse-wf-${tag.replace(/\W+/g, '-')}`;
  const prompt = `e2e 재사용 ${tag}`;

  // 1. 이미지 입력이 있는 커스텀 워크플로 준비
  await openCustomFromGraph(page, wfName, GRAPH);
  await setSlotMode(page, '이미지', '나');
  await saveCustom(page);

  // 2. 갤러리에 표시할 이미지 생성
  await seedJob(request, prompt);
  await page.goto('/#gallery');
  const thumb = page.locator(`img[alt="${prompt}"]`).first();
  await expect(thumb).toBeVisible({ timeout: 15_000 });
  const thumbSrc = await thumb.getAttribute('src');
  expect(thumbSrc).toBeTruthy();

  // 3. 뷰어에서 '입력으로 쓰기' 클릭 → 편집 화면 입력에 그 사진 표시
  await thumb.click();
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: '더보기' }).click(); // 드문 동작은 더보기 안(GAL-001)
  await viewer.getByRole('menuitem', { name: '입력으로 쓰기' }).click();
  await expect(viewer).toBeHidden();

  await expectTab(page, '홈');
  const inputImg = page.getByRole('img', { name: '이미지' });
  await expect(inputImg).toBeVisible();
  await expect(inputImg).toHaveAttribute('src', thumbSrc ?? '');
});
