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

// edit_001 · edit_002: 편집 → 원본·참고 올리기 → 편집(가짜 엔진) → 갤러리 → 뷰어에서 다시 편집
test('edit_001_e2e 머리 교체: 두 이미지를 올려 편집하고 결과에서 다시 편집으로 간다', async ({ page }) => {
  const prompt = `e2e 편집 ${test.info().project.name} ${Date.now()}`;
  await page.goto('/#create');
  await page.getByRole('radio', { name: '편집', exact: true }).click();
  await page.getByRole('radio', { name: '머리 교체' }).click();
  const go = page.getByRole('button', { name: '편집', exact: true });
  await expect(go).toBeDisabled();
  await expect(page.getByText('원본 이미지를 골라 주세요')).toBeVisible();

  await page
    .getByLabel('원본 고르기')
    .setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: png(30, 45, [200, 90, 60]) });
  await expect(page.getByRole('img', { name: '원본' })).toBeVisible();
  await expect(page.getByText('참고 이미지를 골라 주세요')).toBeVisible();
  await page
    .getByLabel('참고 고르기')
    .setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: png(40, 30, [40, 90, 200]) });
  await expect(page.getByRole('img', { name: '참고' })).toBeVisible();
  await page.getByRole('textbox', { name: '추가 지시(선택)' }).fill(prompt);
  await expect(go).toBeEnabled();
  await go.click();

  await expect(page.locator(`[aria-label="${prompt}"], img[alt="${prompt}"]`).first()).toBeAttached({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: '갤러리' }).click();
  await page.locator(`img[alt="${prompt}"]`).first().click({ timeout: 15_000 });
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await expect(viewer.getByText(/머리 교체 · /)).toBeVisible();
  await expect(viewer.getByText('832×1248')).toBeVisible(); // 원본 2:3 → 1MP

  await viewer.getByRole('button', { name: '편집', exact: true }).click();
  await expect(viewer).toBeHidden();
  await expect(page.getByRole('radio', { name: '편집', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('img', { name: '원본' })).toBeVisible();
});
