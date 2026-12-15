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

// wf_002 · cus_001: 워크플로 파일 올리기 → 커스텀으로 승격 → 칸 선택 → 실행 → 뷰어 "편집"으로 다시 커스텀
const GRAPH = {
  '1': { class_type: 'LoadImage', inputs: { image: 'source.png' } },
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

test('cus_001_e2e 워크플로를 커스텀으로 올려 필요한 옵션만 바꿔 실행한다', async ({ page }) => {
  const tag = `${test.info().project.name} ${Date.now()}`;
  const name = `head-swap-${tag.replace(/\W+/g, '-')}`;
  const prompt = `e2e 커스텀 ${tag}`;
  await page.goto('/#workflow');
  // WF-002: 올리기 = 엔진 workflows/ 폴더에 파일로 저장(이름은 파일 이름).
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(GRAPH)) });
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: '샘플링' })).toBeVisible();

  await page.getByRole('button', { name: '커스텀으로' }).click();
  await expect(page.getByRole('heading', { name: '홈', exact: true })).toBeVisible();
  // 화면이 바뀌므로 무엇이 생겼는지 알린다(되돌리기 포함).
  await expect(page.getByText(`홈에 커스텀 「${name}」 추가`)).toBeVisible();
  // 승격하면 바로 칸 선택으로 간다(CUS-001 추가 흐름).
  // CUS-001: 새 커스텀은 주 프롬프트 한 칸이 이미 골라져 있다.
  await expect(
    page
      .getByRole('heading', { name: /^홈에 보이는 칸/ })
      .locator('..')
      .locator('..')
      .getByRole('button', { name: /^프롬프트, (나|친구)/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^이미지, 고정/ }).click();
  await page.getByRole('radio', { name: /^나/ }).click();
  await page.getByRole('button', { name: '완료' }).click();
  await page.getByRole('button', { name: '저장 · 홈 칸 2개' }).click();

  await page.getByRole('textbox', { name: '프롬프트' }).fill(prompt);
  await page
    .getByLabel('이미지 고르기')
    .setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: png(30, 45, [200, 90, 60]) });
  await expect(page.getByRole('img', { name: '이미지' })).toBeVisible();
  await expect(page.getByRole('radiogroup').filter({ hasText: '고정' })).toHaveCount(0); // 실행 화면에는 노출한 옵션만
  // 옵션 편집은 취소로 버린다: 고친 설정이 실행 화면에 반영되지 않는다.
  await page.getByRole('button', { name: '편집' }).click();
  await page.getByRole('button', { name: /^이미지, 나/ }).click();
  await page.getByRole('radio', { name: /^고정/ }).click();
  await page.getByRole('button', { name: '완료' }).click();
  await page.getByRole('button', { name: '취소' }).click();
  await page.getByRole('button', { name: '버리기' }).click(); // 고친 게 있으면 버릴지 묻는다
  await expect(page.getByLabel('이미지 고르기')).toBeAttached();
  await page.getByRole('button', { name: '실행' }).click();

  await page.getByRole('button', { name: '갤러리' }).click();
  await page.locator(`img[alt="${prompt}"]`).first().click({ timeout: 15_000 });
  const viewer = page.getByRole('dialog', { name: '이미지 보기' });
  await viewer.getByRole('button', { name: '입력으로 쓰기' }).click();
  await expect(viewer).toBeHidden();
  await expect(page.getByRole('heading', { name: '홈', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: '이미지' })).toBeVisible();
});

// cus_001 @layout: 칸이 많은 워크플로(객체 안 박스 6개 + 샘플링 칸들)도 폰에서 찾고·고치고·고정 값을 비운다. 특정 워크플로 규칙 없음.
const BOXES = Array.from({ length: 6 }, (_, i) => ({
  x: i * 10,
  y: 0,
  metadata: { type: 'text', text: `BOX TEXT ${i + 1} — a long caption that would overflow` },
}));
const WIDE = {
  '3': {
    class_type: 'KSampler',
    inputs: { model: ['4', 0], seed: 7, steps: 20, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: 1 },
  },
  '6': { class_type: 'CLIPTextEncode', inputs: { clip: ['4', 1], text: 'a quiet poster' } },
  '7': { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
  '25': { class_type: 'CreateBoundingBoxes', inputs: { editor_state: { __value__: BOXES } } },
  '9': { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'wide' } },
};

test('cus_001_e2e 칸이 많은 커스텀을 폰에서 찾고 고정 값을 비워 저장한다 @layout', async ({ page, request }) => {
  const name = `wide-${test.info().project.name}-${Date.now()}`;
  const shot = (n: string) =>
    process.env.BITTEN_SHOTS
      ? page.screenshot({ path: `${process.env.BITTEN_SHOTS}/${test.info().project.name}-${n}.png` })
      : undefined;
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(WIDE)) });
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('button', { name: '커스텀으로' }).click();

  const sheet = page.getByRole('dialog', { name: '커스텀 편집' });
  await expect(
    sheet
      .getByRole('heading', { name: /^홈에 보이는 칸/ })
      .locator('..')
      .locator('..')
      .getByRole('button', { name: /^프롬프트, (나|친구)/ }),
  ).toBeVisible();
  await page.waitForTimeout(600); // 시트가 다 올라온 뒤 찍는다
  await shot('1-list');

  await sheet.getByRole('searchbox', { name: '칸 찾기' }).fill('cfg');
  await expect(sheet.getByRole('button', { name: /^CFG, 고정/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^박스 1/ })).toHaveCount(0);
  await shot('2-search');
  await sheet.getByRole('searchbox', { name: '칸 찾기' }).fill('');

  await sheet.getByRole('button', { name: /^박스 1, 고정/ }).click();
  const field = page.getByRole('dialog', { name: '박스 1' });
  await field.getByRole('textbox').first().fill('');
  await page.waitForTimeout(600);
  await shot('3-field');
  await field.getByRole('button', { name: '완료' }).click();
  await expect(sheet.getByRole('button', { name: /^박스 1, 고정/ })).toContainText('빈 값');
  await sheet.getByRole('button', { name: '저장 · 홈 칸 1개' }).click();
  await expect(sheet).toBeHidden();

  const customs = (await (await request.get('/api/customs')).json()) as {
    name: string;
    values: Record<string, unknown>;
  }[];
  const saved = customs.find((c) => c.name.startsWith(name));
  expect(saved?.values['25.editor_state#/__value__/0/metadata/text']).toBe('');
});
