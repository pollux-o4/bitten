import { expect, test } from '@playwright/test';
import { seedJob } from './support/seed-job';

// bak_001: 설정에서 백업 → 같은 파일로 되살리기 미리보기 요약 → 완료 요약. 화면에 JSON·경로 노출 0.
test('bak_001_settings_backup_restore_summary', async ({ page, request }) => {
  const tag = `${test.info().project.name}-${Date.now()}`;
  await seedJob(request, `백업 ${tag}`);
  await expect
    .poll(async () =>
      (await (await request.get('/api/assets')).json()).some((a: { prompt: string }) => a.prompt === `백업 ${tag}`),
    )
    .toBe(true);

  await page.goto('/#settings/engine');
  const panel = page.locator('.backup-panel');
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: '백업 만들기' }).click();
  const name = (await download).suggestedFilename();
  expect(name).toMatch(/^bitten-백업-\d{4}-\d{2}-\d{2}\.bitten$/);
  const file = test.info().outputPath(name);
  await (await download).saveAs(file);

  await panel.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByText(/사진 \d+장 · 커스텀 \d+개 · .+ 백업/)).toBeVisible();
  await page.getByRole('button', { name: '되살리기 시작' }).click();
  // 같은 백업을 합치면 모두 이미 있음
  await expect(page.getByText(/0장 추가, \d+장은 이미 있음/)).toBeVisible();

  // 화면에 보이는 글자에 원시 데이터·파일 경로가 새지 않는다.
  const main = page.locator('main');
  const seen = { useInnerText: true };
  await expect(main).not.toContainText('{', seen);
  await expect(main).not.toContainText('.json', seen);
  await expect(main).not.toHaveText(/[A-Za-z]:\\|\/[a-z]+\/[a-z]+/, seen);
});
