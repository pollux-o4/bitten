import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

/** 단색 RGB PNG(진짜 파일). host는 머리에서 크기를 읽는다(EDIT-002). */
function png(width: number, height: number, rgb: [number, number, number]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// wf_002 · cus_001: 워크플로 가져오기 → 커스텀으로 승격 → 옵션 토글 → 실행 → 뷰어 "편집"으로 다시 커스텀
const GRAPH = {
  '1': { class_type: 'LoadImage', inputs: { image: 'source.png' } },
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

test('cus_001_e2e 워크플로를 커스텀으로 올려 필요한 옵션만 바꿔 실행한다', async ({ page }) => {
  const tag = `${test.info().project.name} ${Date.now()}`;
  const name = `머리 교체 ${tag}`;
  const prompt = `e2e 커스텀 ${tag}`;
  await page.goto('/#workflow');
  await page.getByRole('textbox', { name: '워크플로 이름' }).fill(name);
  await page.getByRole('textbox', { name: 'API 형식 JSON' }).fill(JSON.stringify(GRAPH));
  await page.getByRole('button', { name: '가져오기' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '샘플링' })).toBeVisible();

  await page.getByRole('button', { name: '커스텀으로' }).click();
  await expect(page.getByRole('radio', { name: '커스텀' })).toHaveAttribute('aria-checked', 'true');
  // 승격하면 바로 옵션 토글로 간다(CUS-001 추가 흐름).
  await page.getByRole('switch', { name: '프롬프트 · CLIPTextEncode' }).click();
  await page.getByRole('switch', { name: '이미지 · LoadImage' }).click();
  await page.getByRole('button', { name: '저장' }).click();

  await page.getByRole('textbox', { name: '프롬프트 · CLIPTextEncode' }).fill(prompt);
  await page
    .getByLabel('이미지 · LoadImage 고르기')
    .setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: png(30, 45, [200, 90, 60]) });
  await expect(page.getByRole('img', { name: '이미지 · LoadImage' })).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0); // 실행 화면에는 노출한 옵션만
  await page.getByRole('button', { name: '실행' }).click();

  await page.getByRole('button', { name: '갤러리' }).click();
  await page.locator(`img[alt="${prompt}"]`).first().click({ timeout: 15_000 });
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '편집', exact: true }).click();
  await expect(viewer).toBeHidden();
  await expect(page.getByRole('radio', { name: '커스텀' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('img', { name: '이미지 · LoadImage' })).toBeVisible();
});
