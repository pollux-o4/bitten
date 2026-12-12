import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// m3 튜토리얼: 문서가 정본. 문서의 「이름」이 시작 화면에 모두 보이는지 확인하고 스크린샷을 남긴다.
const DIR = join(import.meta.dirname, '../../../docs/tutorials');
const tutorials = readdirSync(DIR)
  .filter((f) => /^\d{2}-.+\.md$/.test(f))
  .map((f) => {
    const md = readFileSync(join(DIR, f), 'utf8');
    return {
      file: f,
      screen: md.match(/^화면: (#\w+)$/m)?.[1] ?? '',
      names: [...new Set([...md.matchAll(/「([^」]+)」/g)].map((m) => m[1] ?? ''))],
    };
  });

test('tutorials_exist: 튜토리얼은 3개 이상이고 모두 시작 화면을 적는다', () => {
  expect(tutorials.length).toBeGreaterThanOrEqual(3);
  for (const t of tutorials) expect(t.screen, t.file).not.toBe('');
});

for (const t of tutorials) {
  test(`tutorial_matches_screen: ${t.file}`, async ({ page }) => {
    await page.goto(`/${t.screen}`);
    for (const name of t.names) {
      const el = page
        .getByRole('heading', { name, exact: true })
        .or(page.getByRole('button', { name, exact: true }))
        .or(page.getByLabel(name, { exact: true }))
        .or(page.getByText(name, { exact: true }));
      await expect(el.first(), `${t.file}: 「${name}」`).toBeVisible();
    }
    await page.screenshot({ path: test.info().outputPath(`${t.file}.png`), fullPage: true });
  });
}
