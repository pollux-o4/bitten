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
