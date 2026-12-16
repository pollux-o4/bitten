import { expect, test } from '@playwright/test';

const ENGINE_ID = 'fake-comfy';

const INITIAL_OFFICIAL = [
  {
    path: 'image/flux_dev.json',
    title: 'Flux Dev',
    state: 'update',
    models: [
      {
        name: 'flux1-dev.safetensors',
        size: 12_000_000_000,
        license: 'FLUX.1-dev Non-Commercial',
      },
    ],
  },
];

const SYNCED_OFFICIAL = [
  {
    ...INITIAL_OFFICIAL[0],
    state: 'current',
  },
];

const WORKFLOW_DETAIL = {
  id: `${ENGINE_ID}:comfyui_official/image/flux_dev.json`,
  name: 'Flux Dev',
  engine: ENGINE_ID,
  path: 'comfyui_official/image/flux_dev.json',
  nodes: 1,
  modified: 1_700_000_000_000,
  notes: [],
  layout: {
    nodes: [
      {
        id: '1',
        type: 'CheckpointLoaderSimple',
        title: 'Load Checkpoint',
        x: 0,
        y: 0,
        w: 220,
        h: 90,
        mode: 0,
        missing: true,
        inputs: [],
        outputs: [],
      },
    ],
    links: [],
    groups: [],
  },
  groups: [],
  options: [],
  graph: {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'flux1-dev.safetensors' } },
  },
};

test('wf_002_official_workflows_sync_and_missing_model_license', async ({ page }) => {
  let synced = false;

  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        ok: true,
        engines: [{ id: ENGINE_ID, label: 'Fake ComfyUI', state: 'up', queue: 0 }],
        ram: { used: 4, total: 32 },
      },
    }),
  );

  await page.route(`**/api/engines/${ENGINE_ID}/official`, (route) =>
    route.fulfill({ json: synced ? SYNCED_OFFICIAL : INITIAL_OFFICIAL }),
  );

  await page.route(`**/api/engines/${ENGINE_ID}/official/syncs`, async (route) => {
    const body = route.request().postDataJSON() as { paths?: string[] };
    expect(body.paths).toEqual(['image/flux_dev.json']);
    synced = true;
    await route.fulfill({ json: SYNCED_OFFICIAL });
  });

  await page.route('**/api/workflows', (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({
      json: synced
        ? [
            {
              id: WORKFLOW_DETAIL.id,
              name: WORKFLOW_DETAIL.name,
              engine: ENGINE_ID,
              path: WORKFLOW_DETAIL.path,
              nodes: WORKFLOW_DETAIL.nodes,
              modified: WORKFLOW_DETAIL.modified,
              notes: [],
            },
          ]
        : [],
    });
  });

  await page.route(
    (url) => url.pathname.startsWith('/api/workflows/'),
    (route) => route.fulfill({ json: WORKFLOW_DETAIL }),
  );

  await page.goto('/');
  await page.getByRole('button', { name: '워크플로' }).click();

  // 664개를 늘어놓지 않는다: 알릴 것(받은 템플릿의 업데이트)만 한 줄로 뜨고 바로 받는다
  await expect(page.getByText('받은 공식 템플릿에 업데이트 1개')).toBeVisible();
  await page.getByRole('button', { name: '모두 받기' }).click();
  await expect(page.getByText('받은 공식 템플릿에 업데이트 1개')).toHaveCount(0);

  // 나머지는 찾을 때만: 입구 → 카드 격자, 카드를 누르면 자세히 시트, 받은 템플릿은 '열기'로 내 워크플로처럼 열린다
  await page.getByRole('button', { name: /공식 템플릿 찾기/ }).click();
  await expect(page.getByRole('heading', { name: 'ComfyUI 공식 템플릿' })).toBeVisible();
  await expect(page.getByText('FLUX.1-dev Non-Commercial')).toHaveCount(0); // 라이선스 같은 부가 정보는 그리지 않는다
  await expect(page.getByRole('heading', { name: '워크플로', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Flux Dev' }).click();
  const sheet = page.getByRole('dialog', { name: 'Flux Dev' });
  await sheet.getByRole('button', { name: '열기' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Flux Dev' })).toBeVisible();
});

test('core_m2_missing_model_download_in_app_with_space_check', async ({ page }) => {
  const model = {
    name: 'flux1-dev.safetensors',
    size: 12_000_000_000,
    license: 'FLUX.1-dev Non-Commercial',
    url: 'https://example.test/flux1-dev.safetensors',
    directory: 'checkpoints',
  };
  let phase: 'missing' | 'full' | 'running' | 'done' = 'full';
  const state = (status: string, received: number) => ({
    engine: ENGINE_ID,
    name: model.name,
    directory: model.directory,
    received,
    total: 100,
    status,
  });

  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        ok: true,
        engines: [{ id: ENGINE_ID, label: 'Fake ComfyUI', state: 'up', queue: 0 }],
        ram: { used: 4, total: 32 },
      },
    }),
  );
  await page.route(`**/api/engines/${ENGINE_ID}/official`, (route) =>
    route.fulfill({
      json: [{ ...INITIAL_OFFICIAL[0], state: 'current', models: [{ ...model, present: phase === 'done' }] }],
    }),
  );
  await page.route(`**/api/engines/${ENGINE_ID}/model-downloads`, async (route) => {
    expect(route.request().postDataJSON()).toEqual({ name: model.name, url: model.url, directory: model.directory });
    if (phase === 'full') {
      phase = 'missing';
      return route.fulfill({ status: 507, json: { error: 'space', code: 'space.insufficient' } });
    }
    phase = 'running';
    return route.fulfill({ status: 202, json: state('running', 40) });
  });
  let polls = 0;
  await page.route('**/api/model-downloads', (route) => {
    if (phase === 'running' && ++polls > 1) phase = 'done';
    return route.fulfill({
      json: phase === 'running' ? [state('running', 40)] : phase === 'done' ? [state('done', 100)] : [],
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: '워크플로' }).click();
  await page.getByRole('button', { name: /공식 템플릿 찾기/ }).click();
  // 카드에는 파일 이름을 늘어놓지 않는다: 빠진 모델은 자세히 시트에서 파일마다 받는다
  await expect(page.getByText('flux1-dev.safetensors')).toHaveCount(0);
  await page.getByRole('button', { name: 'Flux Dev' }).click();
  // 필요한 모델 카드는 접혀서 열린다(WF-002): 펼쳐야 파일별 동작이 보인다.
  await page.getByRole('button', { name: /필요한 모델/ }).click();
  const get = page.getByRole('button', { name: '받기', exact: true });
  await expect(get).toBeVisible();

  // 공간이 모자라면 시작하지 않고 그 자리에서 사람 말로 알려 준다
  await get.click();
  await expect(page.getByRole('alert').filter({ hasText: '저장 공간 부족' })).toBeVisible();

  // 공간이 생기면 받기 → 진행 링(%) → 있음
  await get.click();
  await expect(page.getByRole('progressbar', { name: '모델 받는 중' })).toBeVisible();
  await expect(page.getByText('40%')).toBeVisible();
  // 다 받으면 그 줄은 '있음'으로 바뀌고 받기 버튼이 사라진다(필요한 모델 목록은 준비 상태까지 함께 보인다)
  await expect(page.getByText('1/1 준비됨')).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: '받기', exact: true })).toHaveCount(0);
});

test('wf_002_model_download_cancel', async ({ page }) => {
  const target = {
    name: 'qwen_3_4b.safetensors',
    directory: 'text_encoders',
    url: 'https://huggingface.co/test/qwen_3_4b.safetensors',
    size: 7_200_000_000,
    present: false,
  };
  const models = [
    target,
    {
      name: 'ae.safetensors',
      directory: 'vae',
      url: 'https://huggingface.co/test/ae.safetensors',
      size: 335_000_000,
      present: true,
    },
    {
      name: 'z_image_turbo_bf16.safetensors',
      directory: 'diffusion_models',
      url: 'https://huggingface.co/test/z_image_turbo_bf16.safetensors',
      size: 6_100_000_000,
      present: false,
    },
  ];
  let running = false;
  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        ok: true,
        engines: [{ id: ENGINE_ID, label: 'Fake ComfyUI', state: 'up', queue: 0 }],
        ram: { used: 4, total: 32 },
      },
    }),
  );
  await page.route(`**/api/engines/${ENGINE_ID}/official`, (route) =>
    route.fulfill({
      json: [{ ...INITIAL_OFFICIAL[0], state: 'new', models }],
    }),
  );
  await page.route(`**/api/engines/${ENGINE_ID}/model-downloads`, (route) => {
    running = true;
    return route.fulfill({
      status: 202,
      json: {
        engine: ENGINE_ID,
        name: target.name,
        directory: target.directory,
        received: 2_448_000_000,
        total: 7_200_000_000,
        status: 'running',
      },
    });
  });
  await page.route(`**/api/engines/${ENGINE_ID}/model-downloads/cancellations`, (route) => {
    expect(route.request().postDataJSON()).toEqual({ name: target.name, directory: target.directory });
    running = false;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/model-downloads', (route) =>
    route.fulfill({
      json: running
        ? [
            {
              engine: ENGINE_ID,
              name: target.name,
              directory: target.directory,
              received: 2_448_000_000,
              total: 7_200_000_000,
              status: 'running',
            },
          ]
        : [],
    }),
  );

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.getByRole('button', { name: '워크플로' }).click();
  await page.getByRole('button', { name: /공식 템플릿 찾기/ }).click();
  await page.getByRole('button', { name: 'Flux Dev' }).click();
  // 필요한 모델 카드는 접혀서 열린다(WF-002): 펼쳐야 파일별 동작이 보인다.
  await page.getByRole('button', { name: /필요한 모델/ }).click();
  await page.getByRole('button', { name: '받기', exact: true }).first().click();

  await expect(page.getByRole('progressbar', { name: '모델 받는 중' })).toBeVisible();
  await expect(page.getByText('34%')).toBeVisible();
  const cancel = page.getByRole('button', { name: '받기 취소' });
  await expect(cancel).toBeVisible();

  await cancel.click();
  await expect(cancel).toHaveCount(0);
  await expect(page.getByRole('button', { name: '받기', exact: true })).toHaveCount(2);
});

test('wf_002_template_filter_sheet @layout', async ({ page }) => {
  const tpl = (title: string, extra: object) => ({ path: `${title}.json`, title, state: 'new', models: [], ...extra });
  await page.route('**/api/engines/*/official', (route) =>
    route.fulfill({
      json: [
        tpl('Flux Edit', {
          kind: 'image',
          tags: ['Image Edit', 'Int8'],
          families: ['FLUX'],
          date: '2025-01-01',
          usage: 9,
        }),
        tpl('Nano Edit', { tags: ['Image Edit', 'Int8'], families: ['Nano'], api: true }),
        tpl('Wan Video', { kind: 'video', tags: ['Text to Video'], families: ['Wan'], date: '2026-01-01' }),
      ],
    }),
  );
  await page.goto('/#workflow/templates');
  const open = page.getByRole('button', { name: /^정렬과 필터/ });
  const sheet = page.getByRole('dialog', { name: '정렬과 필터' });
  const cards = page.locator('.card .name');

  // 분류: 누르면 그 종류만, 다시 누르면 풀린다
  const video = page.getByRole('group', { name: '분류' }).getByRole('button', { name: /^영상/ });
  await video.click();
  await expect(cards).toHaveText(['Wan Video']);
  await video.click();
  await expect(cards).toHaveCount(3);

  // 정렬과 조건은 고르는 즉시 뒤 목록에 반영된다
  await open.click();
  await sheet.getByRole('radio', { name: '날짜' }).click();
  await expect(cards.first()).toHaveText('Wan Video');
  // 기준 다음에 방향: 뒤집어도 날짜를 모르는 것은 맨 뒤다
  await sheet.getByRole('radio', { name: '오래된 순' }).click();
  await expect(cards).toHaveText(['Flux Edit', 'Wan Video', 'Nano Edit']);
  await sheet.getByRole('radio', { name: '최신순' }).click();
  await sheet.getByRole('radio', { name: '내 컴퓨터' }).click();
  await sheet.getByRole('button', { name: /^편집/ }).click();
  await expect(cards).toHaveText(['Flux Edit']);
  // 작업은 하는 일만: 형식(Int8)은 조건이 아니다
  await expect(sheet.getByRole('button', { name: /Int8/ })).toHaveCount(0);
  // 결과가 0개가 되는 값은 고를 수 없다
  await expect(sheet.getByRole('button', { name: /^Nano/ })).toBeDisabled();
  await sheet.getByRole('button', { name: '1개 보기' }).click();
  await expect(sheet).toHaveCount(0);

  // 켠 조건은 목록 위 칩으로 남아 하나씩 뺀다. 정렬은 그대로다
  await expect(page.getByRole('button', { name: '정렬과 필터, 2개 켜짐' })).toBeVisible();
  await page.getByRole('button', { name: '편집 조건 빼기' }).click();
  await expect(cards).toHaveText(['Wan Video', 'Flux Edit']);

  // 닫기: 휴대폰은 머리글을 끌어내리고, 넓은 화면은 Esc
  await open.click();
  if ((page.viewportSize()?.width ?? 0) < 720) {
    const grab = sheet.locator('header');
    await page.waitForTimeout(400); // 올라오는 전환이 끝난 자리에서 잡는다
    const box = await grab.boundingBox();
    if (!box) throw new Error('시트 머리글이 없다');
    await page.mouse.move(box.x + box.width / 2, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 420, { steps: 8 });
    await page.mouse.up();
  } else await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(open).toBeFocused();
});
