import { expect, type Page, test } from '@playwright/test';

// WF-003: 그래프 지도 배치 편집 — 자동 정리·되돌리기·저장, 끌기·취소·떠나기 확인, 확대 도구, 저장 충돌(409).
// 1 → 2로 이어지는데 1이 오른쪽에 있어 자동 정리하면 순서가 뒤집힌다. 3은 묶음 안.
const UI = {
  nodes: [
    { id: 1, type: 'LoadImage', pos: [900, 40], size: [200, 80] },
    { id: 2, type: 'SaveImage', pos: [40, 40], size: [200, 80] },
    { id: 3, type: 'PreviewImage', pos: [500, 500], size: [200, 80] },
  ],
  links: [[1, 1, 0, 2, 0, 'IMAGE']],
  groups: [{ title: '미리보기', bounding: [460, 420, 300, 220] }],
};

type Layout = { nodes: { id: string; x: number; y: number }[] };
type Detail = { id: string; modified: number; layout: Layout };

/** 이름이 겹치지 않는 워크플로를 올리고 상세로 들어간다. 상세의 API id를 돌려준다. */
async function open(page: Page): Promise<string> {
  const name = `canvas-${test.info().project.name}-${Date.now()}-${test.info().title.length}`;
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(UI)) });
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const list = (await (await page.request.get('/api/workflows')).json()) as { id: string; name: string }[];
  const id = list.find((w) => w.name === name)?.id;
  if (!id) throw new Error('uploaded workflow not listed');
  return id;
}
const detail = async (page: Page, id: string) =>
  (await (await page.request.get(`/api/workflows/${encodeURIComponent(id)}`)).json()) as Detail;
const x = (l: Layout, id: string) => l.nodes.find((n) => n.id === id)?.x ?? Number.NaN;
/** 노드에서 실제로 잡히는 점(떠 있는 도구 줄에 가린 곳은 건너뛴다 — 좁은 화면에선 도구 줄이 지도 위에 뜬다). */
const grab = (page: Page, id: string) =>
  page.evaluate((id) => {
    const node = document.querySelector(`[data-node="${id}"]`);
    const r = node?.querySelector('rect')?.getBoundingClientRect();
    if (!node || !r) throw new Error('node not drawn');
    for (const fy of [0.5, 0.25, 0.75])
      for (const fx of [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const [x, y] = [r.left + r.width * fx, r.top + r.height * fy];
        if (node.contains(document.elementFromPoint(x, y))) return [x, y] as const;
      }
    throw new Error('node fully covered');
  }, id);
const nodeX = (page: Page, id: string) =>
  page.locator(`[data-node="${id}"] > rect`).first().getAttribute('x').then(Number);

test('wf_003_e2e 자동 정리를 되돌리고 다시 해서 저장하면 ComfyUI 파일 배치가 바뀐다', async ({ page }) => {
  const id = await open(page);
  const save = page.getByRole('button', { name: 'ComfyUI 파일에 저장' });
  await page.getByRole('button', { name: '배치 편집' }).click();
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '자동 정리' }).click();
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: '되돌리기 (⌘Z)' }).click();
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '다시 하기 (⇧⌘Z)' }).click();
  await save.click();
  await expect(page.getByRole('button', { name: '배치 편집' })).toBeVisible();

  const after = await detail(page, id);
  expect(x(after.layout, '1')).toBeLessThan(x(after.layout, '2'));
  // 저장 뒤 지도도 파일과 같은 자리.
  expect(await nodeX(page, '1')).toBe(x(after.layout, '1'));
});

test('wf_003_e2e 노드를 끌면 옮겨지고, 저장 안 하고 나가려면 묻고, 취소하면 제자리', { tag: '@layout' }, async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: '배치 편집' }).click();
  const before = await nodeX(page, '2');
  const [gx, gy] = await grab(page, '2');
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 60, gy + 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => nodeX(page, '2')).toBeGreaterThan(before);

  await page.getByRole('button', { name: '목록으로' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '계속 편집' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'ComfyUI 파일에 저장' })).toBeVisible();

  await page.getByRole('button', { name: '취소' }).click();
  await expect.poll(() => nodeX(page, '2')).toBe(before);
  await page.getByRole('button', { name: '목록으로' }).click();
  await expect(page.getByLabel('워크플로 파일 고르기')).toBeAttached();
});

test('wf_003_e2e 그 사이 파일이 바뀌면 저장을 멈추고 다시 열면 이어 간다', async ({ page }) => {
  const id = await open(page);
  await page.getByRole('button', { name: '배치 편집' }).click();
  await page.getByRole('button', { name: '자동 정리' }).click();
  // ComfyUI에서 저장한 것처럼 파일을 먼저 바꾼다.
  const d = await detail(page, id);
  const changed = await page.request.put(`/api/workflows/${encodeURIComponent(id)}/layout`, {
    data: { modified: d.modified, placement: { nodes: { '3': [520, 520] }, groups: [] } },
  });
  expect(changed.ok()).toBe(true);

  await page.getByRole('button', { name: 'ComfyUI 파일에 저장' }).click();
  const alert = page.getByRole('alert').filter({ hasText: '저장하지 못했어요' });
  await expect(alert).toBeVisible();
  await alert.getByRole('button', { name: '다시 열기' }).click();
  await expect(alert).toBeHidden();
  // 다시 연 파일 기준: 바뀐 자리가 보이고 초안은 비었다.
  await expect.poll(() => nodeX(page, '3')).toBe(520);
  await expect(page.getByRole('button', { name: 'ComfyUI 파일에 저장' })).toBeDisabled();
});

test('wf_003_e2e 확대 도구와 단축키', async ({ page }) => {
  await open(page);
  const fit = page.getByRole('button', { name: '화면에 맞추기 (Shift+1)' });
  await expect(fit).toBeVisible();
  const pct = page.getByRole('button', { name: '100%로 (Shift+0)' });
  const start = await pct.textContent();
  await page.getByRole('button', { name: '확대 (+)' }).click();
  await expect(pct).not.toHaveText(start ?? '');
  await page.getByRole('group', { name: /ComfyUI 그래프 지도/ }).focus();
  await page.keyboard.press('Shift+Digit1');
  await expect(pct).toHaveText(start ?? '');
  await page.keyboard.press('Shift+Digit0');
  await expect(pct).toHaveText('100%');
});
