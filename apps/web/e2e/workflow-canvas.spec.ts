import { expect, type Page, test } from '@playwright/test';
import { importGraph } from './steps/custom';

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
async function open(page: Page, graph: object = UI): Promise<string> {
  const name = `canvas-${test.info().project.name}-${Date.now()}-${test.info().title.length}`;
  await importGraph(page, name, graph);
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
  await page.getByRole('button', { name: '편집', exact: true }).click();
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '자동 정리' }).click();
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: '되돌리기 (⌘Z)' }).click();
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '다시 하기 (⇧⌘Z)' }).click();
  await save.click();
  await expect(page.getByRole('button', { name: '편집', exact: true })).toBeVisible();

  const after = await detail(page, id);
  expect(x(after.layout, '1')).toBeLessThan(x(after.layout, '2'));
  // 저장 뒤 지도도 파일과 같은 자리.
  expect(await nodeX(page, '1')).toBe(x(after.layout, '1'));
});

test('wf_003_e2e 노드를 끌면 옮겨지고, 저장 안 하고 나가려면 묻고, 취소하면 제자리', { tag: '@layout' }, async ({
  page,
}) => {
  await open(page);
  // 편집에 들어가도 지도와 받침·첫 단추는 그 자리(받침만 펼쳐지고, 좁은 화면은 저장이 다음 줄로).
  const spot = () =>
    page.evaluate(() => {
      const r = (e: Element | null | undefined) => e?.getBoundingClientRect();
      const bar = document.querySelector('[role="toolbar"].edit-bar');
      const [b, f, n] = [r(bar), r(bar?.querySelector('button')), r(document.querySelector('[data-node="1"]'))];
      return [b?.x, b?.y, f?.x, f?.y, f?.height, n?.x, n?.y].map((v) => Math.round(v ?? Number.NaN));
    });
  // 화면 들어오는 전환(밀려 들어옴)이 끝난 뒤의 자리.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  const resting = await spot();
  await page.getByRole('button', { name: '편집', exact: true }).click();
  await expect.poll(spot).toEqual(resting);
  // 들어갈 때는 값 있는 첫 노드에 맞춘다 — 끌 노드가 보이게 전체로.
  await page.getByRole('button', { name: '화면에 맞추기 (Shift+1)' }).click();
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

test('wf_003_e2e 평소 화면에서 고친 값도 편집에서 저장하면 파일 기본값이 되고 다시 열어도 그 값', async ({ page }) => {
  const id = await open(page);
  const save = page.getByRole('button', { name: 'ComfyUI 파일에 저장' });
  await page.getByRole('button', { name: /^묶음 밖/ }).click();
  await page.getByRole('complementary', { name: '이번 실행 값' }).getByRole('textbox').first().fill('mine');
  await page.getByRole('button', { name: '편집', exact: true }).click();
  // 편집 중엔 값 패널을 내린다(값은 지도 칸에서 고친다). 저장이 무엇을 하는지는 저장 단추 풍선이 알린다.
  await expect(page.getByRole('complementary', { name: '이번 실행 값' })).toBeHidden();
  await expect(page.getByRole('button', { name: '실행' })).toBeHidden();
  await expect(save).toHaveAttribute('data-tip', /기본값/);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole('button', { name: '편집', exact: true })).toBeVisible();

  const after = (await (await page.request.get(`/api/workflows/${encodeURIComponent(id)}`)).json()) as {
    options: { key: string; value: unknown }[];
  };
  expect(after.options.find((o) => o.key === '2.filename_prefix')?.value).toBe('mine');
  await page.reload();
  await page.getByRole('button', { name: /^묶음 밖/ }).click();
  await expect(page.getByRole('complementary', { name: '이번 실행 값' }).getByRole('textbox').first()).toHaveValue(
    'mine',
  );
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
  await page.getByRole('button', { name: '편집', exact: true }).click();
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
  await page.getByRole('group', { name: /ComfyUI 워크플로 지도/ }).focus();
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
// 데스크톱은 아래 탭 바 대신 사이드바(UI-009)라 캔버스가 그 옆을 채우고, 휴대폰 가로는 탭 바를 숨긴다. 떠 있는 면은 캔버스 안에 머문다.
for (const [width, height, minCanvas, side] of [
  [1680, 900, 1300, true],
  [812, 375, 700, false],
] as const) {
  test(`wf_002_e2e_wide_canvas ${width}x${height} 캔버스가 창 폭을 채우고 떠 있는 면은 캔버스 안에 머물며 열 때 밀리지 않는다`, async ({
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
    const [graph, panel] = await Promise.all([box('.graph.canvas'), box('.stage > .graph ~ *')]);
    // 셸의 읽기 폭(1120px)에 묶이지 않는다.
    expect(graph.width).toBeGreaterThan(minCanvas);
    await expect(page.locator('.tab')).toBeHidden();
    expect(panel.y + panel.height).toBeLessThanOrEqual(graph.y + graph.height);
    if (side) {
      // 캔버스는 사이드바와 겹치지 않는다.
      const bar = await box('nav.side');
      expect(graph.x).toBeGreaterThanOrEqual(bar.x + bar.width);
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
  // 부하가 크면 시트가 올라오는 전환이 폴링 시간보다 길다: 끝이 있는 전환이 끝난 자리에서 잰다.
  await page
    .locator('.dsheet')
    .first()
    .evaluate((el) =>
      Promise.all(
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
          .map((a) => a.finished),
      ),
    );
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

// WF-002 지도 노드 모양: ComfyUI 편집기처럼 소켓 줄, 위젯 종류별 칸(글 상자·숫자·고르기·스위치), 빈 프롬프트 칸도 보인다.
const SHAPE = {
  nodes: [
    {
      id: 4,
      type: 'CheckpointLoaderSimple',
      pos: [0, 0],
      size: [315, 98],
      outputs: [
        { name: 'MODEL', type: 'MODEL', links: [2] },
        { name: 'CLIP', type: 'CLIP', links: [1] },
        { name: 'VAE', type: 'VAE', links: [] },
      ],
      widgets_values: ['sd15.safetensors'],
    },
    {
      id: 6,
      type: 'CLIPTextEncode',
      pos: [400, 0],
      size: [400, 200],
      inputs: [{ name: 'clip', type: 'CLIP', link: 1 }],
      outputs: [{ name: 'CONDITIONING', type: 'CONDITIONING', links: [3] }],
      widgets_values: [''],
    },
    {
      id: 3,
      type: 'KSampler',
      pos: [900, 0],
      size: [315, 262],
      inputs: [
        { name: 'model', type: 'MODEL', link: 2 },
        { name: 'positive', type: 'CONDITIONING', link: 3 },
        { name: 'negative', type: 'CONDITIONING', link: null },
        { name: 'latent_image', type: 'LATENT', link: null },
      ],
      outputs: [{ name: 'LATENT', type: 'LATENT', links: [] }],
      widgets_values: [42, 'fixed', 20, 7, 'euler', 'normal', 1],
    },
  ],
  links: [
    [1, 4, 1, 6, 0, 'CLIP'],
    [2, 4, 0, 3, 0, 'MODEL'],
    [3, 6, 0, 3, 1, 'CONDITIONING'],
  ],
  groups: [],
};

test('wf_002_map_shape_e2e 지도 노드는 ComfyUI처럼 소켓과 위젯 종류별 칸으로 그린다', async ({ page }) => {
  await open(page, SHAPE);
  await page.getByRole('button', { name: '100%로 (Shift+0)' }).click();
  if (process.env.BITTEN_SHOTS)
    await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/map-${test.info().project.name}.png` });
  const clip = page.locator('[data-node="6"]');
  await expect(clip.locator('.wg-textarea')).toHaveCount(1); // 빈 프롬프트도 글 상자로 남는다
  await expect(clip.locator('.socket')).toHaveCount(2); // clip 입력 · CONDITIONING 출력
  const sampler = page.locator('[data-node="3"]');
  await expect(sampler.locator('.wg-number').first()).toBeVisible();
  await expect(sampler.locator('.wg-combo').first()).toBeVisible();
  if (process.env.BITTEN_SHOTS) {
    await page.mouse.move(800, 600);
    await page.mouse.down();
    await page.mouse.move(300, 650, { steps: 8 });
    await page.mouse.up();
    await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/map2-${test.info().project.name}.png` });
    await page.locator('[data-node="3"]').screenshot({ path: `${process.env.BITTEN_SHOTS}/node3.png` });
  }
  if (process.env.BITTEN_SHOTS)
    await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/map-${test.info().project.name}.png` });
});

test('wf_002_panel_fold_e2e 노드 이동은 ‹ 순번 › 한 덩어리, 패널을 접으면 실행 줄까지 모두 접힌다', async ({
  page,
}) => {
  test.skip(test.info().project.name !== 'desktop', '떠 있는 패널은 넓은 화면만');
  await open(page);
  await page.getByRole('button', { name: '화면에 맞추기 (Shift+1)' }).click();
  const [x0, y0] = await grab(page, '2');
  await page.mouse.click(x0, y0);
  const step = page.getByRole('group', { name: '이전 노드 · 다음 노드' });
  await expect(step).toContainText(/\d\/\d/);
  if (process.env.BITTEN_SHOTS)
    await page.locator('form.head').screenshot({ path: `${process.env.BITTEN_SHOTS}/head-open.png` });
  await page.getByRole('button', { name: '값 패널 접기' }).click();
  await expect(page.getByRole('button', { name: '실행' })).toHaveCount(0);
  await expect(step).toHaveCount(0);
  // 접힌 패널은 머리 높이로 줄어든다(아래 빈 면이 남지 않고 지도가 보인다).
  const panel = page.getByRole('complementary', { name: '이번 실행 값' });
  const head = page.locator('form.head');
  await expect
    .poll(async () => ((await panel.boundingBox())?.height ?? 999) - ((await head.boundingBox())?.height ?? 0))
    .toBeLessThan(24);
  if (process.env.BITTEN_SHOTS) await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/panel-fold.png` });
  await page.getByRole('button', { name: '값 패널 펼치기' }).click();
  await expect(page.getByRole('button', { name: '실행' })).toBeVisible();
});

test('wf_003_inline_e2e 편집 중 지도 칸을 누르면 그 자리에서 고치고, 저장하면 기본값이며 값 패널도 같은 값', {
  tag: '@layout',
}, async ({ page }) => {
  // 한 화면에 담기는 노드 하나: 들어가자마자 100%라 칸이 읽히고 눌린다.
  const id = await open(page, {
    nodes: [{ id: 2, type: 'SaveImage', pos: [0, 0], size: [320, 90] }],
    links: [],
    groups: [],
  });
  const shot = async (n: string) => {
    if (!process.env.BITTEN_SHOTS) return;
    await page.waitForTimeout(300); // 피어나기가 끝난 모습
    await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/inline-${n}-${test.info().project.name}.png` });
  };
  const save = page.getByRole('button', { name: 'ComfyUI 파일에 저장' });
  await page.getByRole('button', { name: '편집', exact: true }).click();
  const cell = page.locator('[data-key="2.filename_prefix"]');
  await expect(cell).toBeInViewport();
  await page.waitForTimeout(400); // 카메라 이동이 멈출 때까지
  await shot('idle');
  await cell.click();
  // 별도 카드 없이 칸 자리가 그대로 입력이 된다(같은 자리·크기).
  const card = page.locator('.cell-edit');
  const input = card.getByRole('textbox');
  // 칸을 따라 매 프레임 자리를 맞춘다: 카메라가 멈춘 뒤 같은 자리·크기로 모인다.
  const gap = async () => {
    const [a, b] = await Promise.all([cell.locator('.frame').boundingBox(), input.boundingBox()]);
    return (
      Math.abs((a?.x ?? 0) - (b?.x ?? 9)) +
      Math.abs((a?.y ?? 0) - (b?.y ?? 9)) +
      Math.abs((a?.width ?? 0) - (b?.width ?? 9))
    );
  };
  await expect.poll(gap, { timeout: 2000 }).toBeLessThan(3);
  await expect(input).toBeFocused();
  await shot('open');
  await input.fill('inline');
  await input.press('Enter');
  await expect(card).toBeHidden();
  await expect(cell.locator('text.num')).toHaveText('inline');
  await shot('done');
  // Esc는 카드만 닫고 편집은 이어 간다(편집 단축키로 새지 않는다).
  await cell.click();
  await expect(card.getByRole('textbox')).toHaveValue('inline');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole('button', { name: '편집', exact: true })).toBeVisible();
  const after = (await (await page.request.get(`/api/workflows/${encodeURIComponent(id)}`)).json()) as {
    options: { key: string; value: unknown }[];
  };
  expect(after.options.find((o) => o.key === '2.filename_prefix')?.value).toBe('inline');
  // 편집을 마치면 값 패널이 돌아오고 같은 값(한 원본).
  const panel = page.getByRole('complementary', { name: '이번 실행 값' });
  await panel.getByRole('button', { name: /^설정/ }).click();
  await expect(panel.getByRole('textbox').first()).toHaveValue('inline');
});

test('wf_003_e2e 편집 중 휠(가운데) 단추로 노드를 끌면 노드는 그대로, 화면만 이동', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '편집', exact: true }).click();
  await page.getByRole('button', { name: '화면에 맞추기 (Shift+1)' }).click();
  const before = await nodeX(page, '2');
  const [gx, gy] = await grab(page, '2');
  const screenX = async () => (await page.locator('[data-node="2"] > rect').first().boundingBox())?.x ?? 0;
  const seen = await screenX();
  await page.mouse.move(gx, gy);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(gx + 80, gy + 30, { steps: 6 });
  await page.mouse.up({ button: 'middle' });
  expect(await nodeX(page, '2')).toBe(before);
  await expect(page.getByRole('button', { name: '되돌리기 (⌘Z)' })).toBeDisabled();
  expect(await screenX()).toBeGreaterThan(seen + 40);
});

test('wf_002_e2e 캔버스 위 두 모서리: 오른쪽 위 실행 기록 단추는 왼쪽 위 편집 막대와 같은 크기', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '실행', exact: true }).click();
  const history = page.getByRole('button', { name: /^실행 기록 \d+장$/ });
  await expect(history).toBeVisible({ timeout: 15_000 });
  const edit = page.getByRole('toolbar', { name: '편집' });
  await expect(async () => {
    const [a, b] = await Promise.all([history.boundingBox(), edit.boundingBox()]);
    expect(Math.abs((a?.height ?? 0) - (b?.height ?? 0))).toBeLessThan(1);
    expect(Math.abs((a?.width ?? 0) - (b?.height ?? 0))).toBeLessThan(1);
    expect(Math.abs((a?.y ?? 0) - (b?.y ?? 0))).toBeLessThan(1);
  }).toPass();
  if (process.env.BITTEN_SHOTS) await page.screenshot({ path: `${process.env.BITTEN_SHOTS}/corners.png` });
  if (process.env.BITTEN_SHOTS && test.info().project.name === 'desktop') {
    await page.getByRole('button', { name: '값 패널 접기' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env.BITTEN_SHOTS}/corners-fold.png`,
      clip: { x: 280, y: 90, width: 960, height: 140 },
    });
    await history.click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env.BITTEN_SHOTS}/corners-open.png`,
      clip: { x: 280, y: 90, width: 960, height: 300 },
    });
  }
});
