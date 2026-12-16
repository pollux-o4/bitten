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

export const slot = (root: Page | Locator, label: string, mode?: SlotMode | RegExp) =>
  root.getByRole('button', {
    name: new RegExp(`^${label}, ${mode instanceof RegExp ? mode.source : (mode ?? '')}`),
  });

export async function setSlotMode(page: Page, label: string, mode: SlotMode) {
  await slot(page, label).first().click();
  await page.getByRole('radio', { name: new RegExp(`^${mode}`) }).click();
  await page.getByRole('button', { name: '완료' }).click();
}

export const expectPromptExposed = (page: Page) => expect(slot(page, '프롬프트', /(나|친구)/).first()).toBeVisible();

export async function saveCustom(page: Page) {
  await page.getByRole('button', { name: /^저장/ }).click();
  await expect(page.getByRole('heading', { name: '홈', exact: true, level: 1 })).toBeVisible();
}
