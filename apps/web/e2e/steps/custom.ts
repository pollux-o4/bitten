import { expect, type Locator, type Page } from '@playwright/test';

// CUS-001 커스텀 편집의 화면 조작 SSoT. 칸 UI가 바뀌면 여기만 고친다.
export type SlotMode = '고정' | '나' | '친구';

const graphFile = (name: string, graph: object) => ({
  name: `${name}.json`,
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(graph)),
});

/** 워크플로 파일을 가져와 상세 화면을 연다. */
export async function importGraph(page: Page, name: string, graph: object) {
  await page.goto('/#workflow');
  await page.getByLabel('워크플로 파일 고르기').setInputFiles(graphFile(name, graph));
}

/** 워크플로 파일을 가져와 커스텀 편집을 연다. */
export async function openCustomFromGraph(page: Page, name: string, graph: object) {
  await importGraph(page, name, graph);
  await page.getByRole('button', { name: '커스텀으로' }).click();
}

/** 칸 버튼("<칸>, <모드>"). mode를 주면 그 모드인 칸만. */
export const slot = (root: Page | Locator, label: string, mode?: SlotMode | RegExp) =>
  root.getByRole('button', {
    name: new RegExp(`^${label}, ${mode instanceof RegExp ? mode.source : (mode ?? '')}`),
  });

/** 칸을 열어 모드를 바꾸고 닫는다. */
export async function setSlotMode(page: Page, label: string, mode: SlotMode) {
  await slot(page, label).first().click();
  await page.getByRole('radio', { name: new RegExp(`^${mode}`) }).click();
  await page.getByRole('button', { name: '완료' }).click();
}

/** 새 커스텀은 주 프롬프트 칸이 이미 노출(나/친구)돼 있다. */
export const expectPromptExposed = (page: Page) => expect(slot(page, '프롬프트', /(나|친구)/).first()).toBeVisible();

/** 커스텀을 저장하고 홈으로 돌아온다. */
export async function saveCustom(page: Page) {
  await page.getByRole('button', { name: /^저장/ }).click();
  await expect(page.getByRole('heading', { name: '홈', exact: true, level: 1 })).toBeVisible();
}
