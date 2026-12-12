import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { parseTutorial, splitNames, tutorialFile } from '../src/lib/help-format.ts';

// HELP-001: 문서가 정본. 앱 도움말과 같은 해석기로 읽어, 「이름」이 시작 화면에 모두 보이는지 확인하고 스크린샷을 남긴다.
// 파일 형식(제목·화면·단계)은 Vitest HELP-001 거킨이 맡고, 여기는 실제 화면 대조만 한다.
const DIR = join(import.meta.dirname, '../../../docs/tutorials');
const tutorials = readdirSync(DIR)
  .filter((f) => /^\d{2}-.+\.md$/.test(f))
  .map((f) => {
    const t = parseTutorial(f, readFileSync(join(DIR, f), 'utf8'));
    const names = t.steps.flatMap((s) =>
      splitNames(s)
        .filter((p) => p.name)
        .map((p) => p.text),
    );
    return { file: f, lang: tutorialFile(f).lang, screen: t.screen, names: [...new Set(names)] };
  });

for (const t of tutorials) {
  test(`tutorial_matches_screen: ${t.file}`, async ({ page }) => {
    // UI-011: 영어판은 영어 화면과 대조한다.
    await page.addInitScript((l) => localStorage.setItem('bitten-locale', l), t.lang);
    // 튜토리얼은 처음 쓰는 사람 기준: 같은 host를 쓰는 다른 테스트가 만든 커스텀이 홈 시작 상태를 바꾸지 않게 비운다.
    await page.route('**/api/customs', (r) =>
      r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.continue(),
    );
    await page.goto(`/#${t.screen}`);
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
