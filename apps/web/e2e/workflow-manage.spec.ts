import { expect, type Page, test } from '@playwright/test';

// WF-002: 목록에서 워크플로와 폴더를 만들고·바꾸고·지운다. 가짜 엔진을 함께 쓰므로 이름은 테스트마다 다르다.
const UI = { nodes: [{ id: 1, type: 'SaveImage', pos: [0, 0], size: [200, 80] }], links: [] };
const uniq = (s: string) => `${s}-${test.info().project.name}-${Date.now()}`;

async function upload(page: Page, name: string) {
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(UI)) });
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('button', { name: '목록으로' }).click();
  await expect(page.getByRole('heading', { name })).toBeHidden();
}
const paths = async (page: Page) =>
  ((await (await page.request.get('/api/workflows')).json()) as { path: string }[]).map((w) => w.path);
const manage = (page: Page, name: string) => page.getByRole('button', { name: `${name} 관리`, exact: true });

test('wf_002_e2e 목록에서 새 폴더에 담고, 폴더 이름을 바꾸고, 폴더째 지운다', { tag: '@layout' }, async ({ page }) => {
  const [name, a, b] = [uniq('wf'), uniq('fa'), uniq('fb')];
  await upload(page, name);
  await page.getByRole('button', { name: '새 폴더' }).click();
  await page.getByRole('textbox', { name: '폴더 이름' }).fill(a);
  const create = page.getByRole('button', { name: /담아 만들기|담을 워크플로를/ });
  await expect(create).toBeDisabled();
  await page.getByRole('checkbox', { name }).click();
  await create.click();
  await expect(page.getByRole('status')).toContainText(a);

  await manage(page, a).click();
  await page.getByRole('textbox', { name: '폴더 이름' }).fill(b);
  await page.getByRole('button', { name: '이름 바꾸기' }).click();
  await expect(manage(page, b)).toBeVisible();
  expect(await paths(page)).toContain(`${b}/${name}.json`);

  await manage(page, b).click();
  await page.getByRole('button', { name: '삭제' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await expect(manage(page, b)).toBeHidden();
  expect((await paths(page)).some((p) => p.includes(name))).toBe(false);
});

test('wf_002_e2e 목록에서 워크플로 이름을 바꾸고 복제하고 지운다', { tag: '@layout' }, async ({ page }) => {
  const [name, next] = [uniq('one'), uniq('two')];
  await upload(page, name);
  await manage(page, name).click();
  await page.getByRole('textbox', { name: '이름' }).fill(next);
  await page.getByRole('button', { name: '변경 저장' }).click();
  await expect(manage(page, name)).toBeHidden();

  await manage(page, next).click();
  await page.getByRole('button', { name: '복제', exact: true }).click();
  await expect(manage(page, `${next} 복사본`)).toBeVisible();

  for (const n of [`${next} 복사본`, next]) {
    await manage(page, n).click();
    await page.getByRole('button', { name: '삭제' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
    await expect(manage(page, n)).toBeHidden();
  }
  expect((await paths(page)).some((p) => p.includes(next))).toBe(false);
});

test('wf_002_e2e 이름을 바꾼 직후 토스트에서 되돌린다', async ({ page }) => {
  const [name, next] = [uniq('old'), uniq('new')];
  await upload(page, name);
  await manage(page, name).click();
  await page.getByRole('textbox', { name: '이름' }).fill(next);
  await page.getByRole('textbox', { name: '이름' }).press('Enter');
  await expect(manage(page, next)).toBeVisible();
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(manage(page, name)).toBeVisible();
});

test('ui_006_fold 폴더를 접으면 바로 사라지고 펼치면 다시 보인다', async ({ page }) => {
  const name = uniq('fold');
  await upload(page, name);
  const group = page.getByRole('button', { name: /^최상위/ });
  const rows = manage(page, name);
  if ((await group.getAttribute('aria-expanded')) === 'false') await group.click();
  await expect(rows).toBeVisible();
  await group.click();
  await expect(rows).toBeHidden();
  await group.click();
  await expect(rows).toBeVisible();
});

test('ui_006_skeleton 목록이 오기 전에는 자리를 보이고, 오면 사라진다', async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((r) => (go = r));
  await page.route('**/api/workflows', async (r) => {
    await held;
    await r.continue();
  });
  await page.goto('/#workflow');
  const wait = page.getByRole('status', { name: '워크플로를 불러오는 중이에요' });
  await expect(wait).toBeVisible();
  go();
  await expect(wait).toBeHidden();
});

test('wf_002_e2e 상세에서 저장하면 빈 화면 없이 새 이름의 상세로 이어진다', async ({ page }) => {
  const [name, next] = [uniq('det'), uniq('moved')];
  await upload(page, name);
  await page.getByText(name, { exact: true }).click();
  await page.getByRole('textbox', { name: '이름' }).fill(next);
  await page.getByRole('button', { name: '변경 저장' }).click();
  await expect(page.getByRole('heading', { name: next })).toBeVisible();
});

test('wf_002_e2e 다른 곳에서 지운 파일을 고치려 하면 까닭을 알리고 목록에서 사라진다', async ({ page }) => {
  const name = uniq('ghost');
  await upload(page, name);
  await manage(page, name).click();
  const list = (await (await page.request.get('/api/workflows')).json()) as { id: string; name: string }[];
  const id = list.find((w) => w.name === name)?.id ?? '';
  await page.request.delete(`/api/workflows/${encodeURIComponent(id)}`);
  await page.getByRole('button', { name: '복제', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('파일을 찾을 수 없어요');
  await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();
  await expect(manage(page, name)).toBeHidden();
});
