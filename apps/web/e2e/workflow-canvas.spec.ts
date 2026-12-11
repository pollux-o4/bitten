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
async function open(page: Page, graph: unknown = UI): Promise<string> {
  const name = `canvas-${test.info().project.name}-${Date.now()}-${test.info().title.length}`;
  await page.goto('/#workflow');
  await page
    .getByLabel('워크플로 파일 고르기')
    .setInputFiles({ name: `${name}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(graph)) });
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

test('wf_002_e2e ComfyUI에서 저장하고 이 창으로 돌아오면 새 내용을 보인다', async ({ page }) => {
  const id = await open(page);
  await expect(page.locator('[data-node="3"]')).toBeVisible();
  const d = await detail(page, id);
  const changed = await page.request.put(`/api/workflows/${encodeURIComponent(id)}/layout`, {
    data: { modified: d.modified, placement: { nodes: { '3': [520, 520] }, groups: [] } },
  });
  expect(changed.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => nodeX(page, '3')).toBe(520);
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
  const alert = page.getByRole('alert').filter({ hasText: '저장 실패' });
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
  // 맞춤(Shift+1)은 배율 하한 없이 전체: 들어갈 때(100% 하한)보다 크게 보이지 않는다.
  await page.keyboard.press('Shift+Digit1');
  await expect
    .poll(async () => Number.parseInt((await pct.textContent()) ?? '0', 10))
    .toBeLessThanOrEqual(Number.parseInt(start ?? '0', 10));
  await page.keyboard.press('Shift+Digit0');
  await expect(pct).toHaveText('100%');
});

test('wf_002_e2e_entry_scale 휴대폰 가로는 들어가자마자 100% 이상(확대 없이 읽고 누름), 맞춤 단추는 전체', {
  tag: '@layout',
}, async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await open(page);
  const pct = page.getByRole('button', { name: '100%로 (Shift+0)' });
  const read = async () => Number.parseInt((await pct.textContent()) ?? '0', 10);
  await expect.poll(read).toBeGreaterThanOrEqual(100);
  const entry = await read();
  await page.getByRole('button', { name: '화면에 맞추기 (Shift+1)' }).click();
  expect(await read()).toBeLessThanOrEqual(entry);
  // 휴대폰 가로는 경로 줄을 숨겨 높이를 패널에 돌려준다.
  await expect(page.locator('.head .meta')).toBeHidden();
});

test('wf_002_e2e_entry_start 노트가 앞에 있는 큰 그래프도 값이 있는 첫 노드가 덮이지 않고 보이며 시작한다', {
  tag: '@layout',
}, async ({ page }) => {
  const noted = {
    ...UI,
    nodes: [
      { id: 9, type: 'MarkdownNote', pos: [-3000, -1500], size: [600, 900], widgets_values: ['# 안내'] },
      ...UI.nodes,
    ],
  };
  for (const [width, height] of [
    [360, 640],
    [735, 684],
    [812, 375],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, noted);
    // 점 가운데를 눌렀을 때 노드가 잡히면(떠 있는 면에 가리지 않으면) 보이는 것이다.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const dot = document.querySelector('circle.editable');
            const r = dot?.getBoundingClientRect();
            if (!dot || !r) return false;
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return Boolean(hit && dot.closest('[data-node]')?.contains(hit));
          }),
        { message: `${width}x${height}` },
      )
      .toBe(true);
    const minimapNode = page.locator('.mini rect.value').first();
    if (width > 600) expect((await minimapNode.boundingBox())?.width).toBeGreaterThan(0);
  }
});

// 넓은 화면과 높이가 낮은 가로 화면(휴대폰 가로)은 같은 배치: 캔버스가 창을 채우고 인스펙터가 옆에 뜬다.
// 데스크톱은 탭 바를 남기고 떠 있는 면이 그 위에서 멈추며, 휴대폰 가로는 탭 바를 숨긴다.
for (const [width, height, minCanvas, dock] of [
  [1680, 900, 1500, true],
  [812, 375, 700, false],
] as const) {
  test(`wf_002_e2e_wide_canvas ${width}x${height} 캔버스가 창 폭을 채우고 떠 있는 면은 탭 바 위에서 멈추며 열 때 밀리지 않는다`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const id = await open(page);
    // 주소로 바로 열어도(불러오는 뼈대 → 상세) 셸 폭이 바뀌며 화면이 밀리지 않는다.
    await page.addInitScript(() => {
      const w = window as unknown as { shift: number };
      w.shift = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
          if (!e.hadRecentInput) w.shift += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('about:blank');
    await page.goto(`/#workflow/${encodeURIComponent(id)}`);
    await expect(page.locator('.graph.canvas')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.01);

    const box = async (sel: string) => {
      const b = await page.locator(sel).first().boundingBox();
      if (!b) throw new Error(`${sel} not drawn`);
      return b;
    };
    const [graph, tab, panel] = await Promise.all([box('.graph.canvas'), box('.tab'), box('.stage > .graph ~ *')]);
    // 셸의 읽기 폭(1120px)에 묶이지 않는다.
    expect(graph.width).toBeGreaterThan(minCanvas);
    if (dock) {
      // 탭 바는 캔버스 안(아래 끝 위)에 뜨고, 떠 있는 면은 탭 바 위에서 멈춘다.
      expect(graph.y + graph.height).toBeGreaterThanOrEqual(tab.y + tab.height);
      expect(panel.y + panel.height).toBeLessThanOrEqual(tab.y);
    } else {
      // 탭 바를 숨기고, 떠 있는 면은 캔버스 안에 머문다.
      await expect(page.locator('.tab')).toBeHidden();
      expect(panel.y + panel.height).toBeLessThanOrEqual(graph.y + graph.height);
    }
    // 페이지는 스크롤되지 않는다.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  });
}

test('wf_002_e2e_sheet_canvas 좁은 화면은 탭 바를 숨겨 시트가 캔버스 아래 끝에 붙고, 고른 노드는 올라온 시트 위에 보인다', {
  tag: '@layout',
}, async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page);
  const box = async (sel: string) => {
    const b = await page.locator(sel).first().boundingBox();
    if (!b) throw new Error(`${sel} not drawn`);
    return b;
  };
  // 상세에서는 탭 바를 숨긴다. 캔버스는 시트 뒤로 화면 아래 끝까지 깔리고, 시트는 캔버스 아래 끝에 맞춰 붙는다. 페이지는 스크롤되지 않는다.
  await expect(page.locator('.tab')).toBeHidden();
  await expect
    .poll(async () => {
      const [graph, sheet] = await Promise.all([box('.graph.canvas'), box('.dsheet')]);
      return Math.abs(graph.y + graph.height - (sheet.y + sheet.height));
    })
    .toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);

  // 값이 있는 노드를 고르면 시트가 반으로 올라오고, 그 노드는 시트에 가리지 않는다.
  const id = await page.evaluate(() =>
    document.querySelector('circle.editable')?.closest('[data-node]')?.getAttribute('data-node'),
  );
  if (!id) throw new Error('no editable node');
  await page.mouse.click(...(await grab(page, id)));
  await expect(page.getByRole('button', { name: /값 높이: 반/ })).toBeVisible();
  await expect
    .poll(async () => {
      const [node, sheet] = await Promise.all([box(`[data-node="${id}"] > rect`), box('.dsheet')]);
      return node.y + node.height <= sheet.y;
    })
    .toBe(true);

  // 뒤로 가면(목록) 탭 바가 돌아온다.
  await page.getByRole('button', { name: '목록으로' }).click();
  await expect(page.locator('.tab')).toBeVisible();
});

test('wf_002_e2e_run_status 실행하면 그 자리에서 끝남을 알리고 결과를 연다', async ({ page }) => {
  await open(page, {
    '1': { class_type: 'SaveImage', inputs: { filename_prefix: 'run', images: ['2', 0] } },
    '2': { class_type: 'KSampler', inputs: { seed: 1, steps: 8 } },
  });
  await page.getByRole('button', { name: '실행', exact: true }).click();
  await page.getByRole('button', { name: '결과 보기' }).click();
  await expect(page.getByRole('dialog', { name: '이미지 보기' })).toBeVisible();
});
