import { expect, type Page, test } from '@playwright/test';

const ENGINE_ID = 'fake-comfy';
const MODEL = { name: 'qwen_3_4b.safetensors', directory: 'text_encoders', present: false };
const DIRS = [
  { dir: 'nvmes', files: 6, bytes: 6e9 },
  { dir: 'moss', files: 2, bytes: 2e9 },
];
const NVMES = Array.from({ length: 6 }, (_, i) => ({
  kind: 'text_encoders',
  name: `nvmes/model-${i}.safetensors`,
  bytes: 1e9,
  engines: [ENGINE_ID],
}));

/** 폴더 목록 응답을 붙잡아 두는 열쇠: 도착 전 화면을 확인하려고. */
async function setup(page: Page) {
  let release: (() => void) | undefined;
  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        ok: true,
        engines: [{ id: ENGINE_ID, label: 'Fake ComfyUI', state: 'up', queue: 0 }],
        ram: { used: 4, total: 32 },
      },
    }),
  );
  await page.route(`**/api/engines/${ENGINE_ID}/official`, (route) =>
    route.fulfill({ json: [{ path: 'image/z.json', title: 'Z Image', state: 'current', models: [MODEL] }] }),
  );
  await page.route('**/api/model-files**', async (route) => {
    const dir = new URL(route.request().url()).searchParams.get('dir');
    if (dir === 'nvmes') await new Promise<void>((r) => (release = r));
    const items = dir === 'nvmes' ? NVMES : [{ ...NVMES[0], name: 'qwen_top.safetensors' }];
    await route.fulfill({ json: { items, dirs: DIRS, total: items.length, offset: 0, limit: 50 } });
  });
  return { release: () => release?.() };
}

test('ui_006_link_picker_push', async ({ page }) => {
  const held = await setup(page);
  await page.goto('/');
  await page.getByRole('button', { name: '워크플로' }).click();
  await page.getByRole('button', { name: /공식 템플릿 찾기/ }).click();
  await page.getByRole('button', { name: 'Z Image' }).click();
  await page.getByRole('button', { name: '내 파일 연결' }).click();

  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: /nvmes/ })).toBeVisible();
  // 맨 위: 하위 폴더 줄 다음에 맨 위 파일
  await expect(sheet.getByRole('button', { name: /qwen_top\.safetensors/ })).toBeVisible();
  const before = await sheet.boundingBox();

  // 누른 뒤 새 목록이 오기 전: 지금 화면을 그대로 둔다(빈 상태가 비치지 않음)
  await sheet.getByRole('button', { name: /nvmes/ }).click();
  await expect(sheet.getByText('이 폴더에 모델 파일이 없어요.')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: /moss/ })).toBeVisible();

  held.release();
  await expect(sheet.getByRole('heading', { name: 'nvmes' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /model-5\.safetensors/ })).toBeVisible();
  // 목록 길이가 바뀌어도 시트 가장자리는 그 자리(흔들림 없음)
  expect(await sheet.boundingBox()).toEqual(before);

  // 뒤로는 한 단계 위(폴더 목록), 시트는 그대로
  await sheet.getByRole('button', { name: 'text_encoders' }).click();
  await expect(sheet.getByRole('heading', { name: '내 파일 연결' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /moss/ })).toBeVisible();
  expect(await sheet.boundingBox()).toEqual(before);
});
