import { expect, type Locator, type Page } from '@playwright/test';

// CUS-001
export type SlotMode = '고정' | '나' | '친구';

const graphFile = (name: string, graph: object) => ({
  name: `${name}.json`,
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(graph)),
});

export async function importGraph(page: Page, name: string, graph: object) {
  await page.goto('/#workflow');
  await page.getByLabel('워크플로 파일 고르기').setInputFiles(graphFile(name, graph));
}

export async function openCustomFromGraph(page: Page, name: string, graph: object) {
  await importGraph(page, name, graph);
  await page.getByRole('button', { name: '커스텀으로' }).click();
}

/** 홈에 보이는 칸은 "이름, 나|친구", 고정 칸은 "이름 값"으로 읽힌다 */
export const slot = (root: Page | Locator, label: string, mode?: SlotMode | RegExp) =>
  root.getByRole('button', {
    name:
      mode === '고정'
        ? new RegExp(`^${label}(?! 홈에 보이기)( |$)`)
        : new RegExp(`^${label}, ${mode instanceof RegExp ? mode.source : (mode ?? '')}`),
  });

/** 고정 ↔ 나: 칸 옆 '홈에 보이기' 토글(친구는 칸을 열어 고른다) */
export async function setSlotMode(page: Page, label: string, mode: Exclude<SlotMode, '친구'>) {
  const toggle = page.getByRole('button', { name: `${label} 홈에 보이기` }).first();
  const want = mode === '나' ? 'true' : 'false';
  if ((await toggle.getAttribute('aria-pressed')) !== want) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', want);
}

export const expectPromptExposed = (page: Page) => expect(slot(page, '프롬프트', /(나|친구)/).first()).toBeVisible();

export async function saveCustom(page: Page) {
  await page.getByRole('button', { name: /^저장/ }).click();
  await expect(page.getByRole('heading', { name: '홈', exact: true, level: 1 })).toBeVisible();
}
