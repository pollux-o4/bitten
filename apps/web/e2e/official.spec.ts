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

  await page.route(`**/api/engines/${ENGINE_ID}/official/sync`, async (route) => {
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

  await expect(page.getByRole('heading', { name: 'ComfyUI 공식 워크플로' })).toBeVisible();
  await expect(page.getByText('업데이트 1개')).toBeVisible();
  await expect(page.getByText('flux1-dev.safetensors')).toBeVisible();
  await expect(page.getByText('FLUX.1-dev Non-Commercial')).toBeVisible();

  await page.getByRole('switch', { name: 'Flux Dev' }).click();
  await page.getByRole('button', { name: '선택한 항목 받기' }).click();

  await expect(page.getByText('최신')).toBeVisible();

  await expect(page.getByRole('heading', { name: /comfyui_official\/image/ })).toBeVisible();
  const officialButton = page.getByRole('button', { name: /Flux Dev/ }).first();
  await expect(officialButton).toBeVisible();
  await officialButton.click();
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
  await page.route(`**/api/engines/${ENGINE_ID}/models/download`, async (route) => {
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
  const get = page.getByRole('button', { name: '받기', exact: true });
  await expect(get).toBeVisible();

  // 공간이 모자라면 시작하지 않고 그 자리에서 사람 말로 알려 준다
  await get.click();
  await expect(page.getByRole('alert').filter({ hasText: '저장 공간이 부족해요' })).toBeVisible();

  // 공간이 생기면 받기 → 진행 막대 → 있음
  await get.click();
  await expect(page.getByRole('progressbar', { name: '모델 받는 중' })).toBeVisible();
  await expect(page.getByText('있음')).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: '받기', exact: true })).toHaveCount(0);
});
