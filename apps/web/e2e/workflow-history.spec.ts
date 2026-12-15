import { expect, test } from '@playwright/test';

// WF-002 실행 기록: 상세는 늘 파일 값으로 열리고, 오른쪽 위 기록을 펼쳐 지난 실행 값을 다시 채운다.
const GRAPH = {
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['8', 0], text: '기본' } },
  '8': { class_type: 'KSampler', inputs: { seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'history' } },
};

test('wf_002_e2e_history 지난 실행 값을 기록에서 골라 다시 채운다 @layout', async ({ page }) => {
  const name = `history-${test.info().project.name}-${Date.now()}`;
  const prompt = `고친 값 ${Date.now()}`;
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(GRAPH)) });
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const history = page.getByRole('button', { name: /^실행 기록 \d+장$/ });
  await expect(history).toHaveCount(0); // 돌린 적 없으면 단추도 없다

  const text = page.getByRole('textbox', { name: '프롬프트' });
  await text.fill(prompt);
  await page.getByRole('button', { name: '실행', exact: true }).click();
  await expect(page.getByRole('button', { name: '결과 보기' })).toBeVisible({ timeout: 15_000 });

  // 다시 열면 파일 값. 기록은 누를 때만 펼친다.
  await page.reload();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(text).toHaveValue('기본');
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('region', { name: /^실행 기록/ })).toHaveCount(0);

  await history.click();
  const list = page.getByRole('region', { name: /^실행 기록/ });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await list.getByRole('button', { name: /값으로 채우기$/ }).click();
  await expect(list).toHaveCount(0); // 채우면 접는다
  await expect(text).toHaveValue(prompt);
  // 덮은 값은 토스트에서 되돌린다.
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(text).toHaveValue('기본');
});
