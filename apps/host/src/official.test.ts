import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createOfficialService, hashWorkflowData, OFFICIAL_DIR } from './official.ts';
import { createHttpTemplateSource, type TemplateSource } from './official-source.ts';
import { createFileStore } from './store.ts';
import { listWorkflows } from './workflow-files.ts';

const VALID_WORKFLOW_A = {
  last_node_id: 1,
  last_link_id: 0,
  nodes: [{ id: 1, type: 'CheckpointLoaderSimple', pos: [0, 0], size: [200, 100], widgets_values: ['a.safetensors'] }],
  links: [],
  groups: [],
  version: 0.4,
};

const VALID_WORKFLOW_B = {
  last_node_id: 1,
  last_link_id: 0,
  nodes: [{ id: 1, type: 'CheckpointLoaderSimple', pos: [0, 0], size: [200, 100], widgets_values: ['b.safetensors'] }],
  links: [],
  groups: [],
  version: 0.4,
};

const VALID_WORKFLOW_USER = {
  last_node_id: 1,
  last_link_id: 0,
  nodes: [
    { id: 1, type: 'CheckpointLoaderSimple', pos: [0, 0], size: [200, 100], widgets_values: ['user.safetensors'] },
  ],
  links: [],
  groups: [],
  version: 0.4,
};

type FixtureModel = { name: string; url: string; directory: string };
// 실제 템플릿처럼 받을 모델은 워크플로 노드 properties.models에 담는다.
const withModels = (data: unknown, models?: FixtureModel[]) => {
  if (!models) return data;
  const w = data as { nodes: object[] };
  return { ...w, nodes: w.nodes.map((n, i) => (i === 0 ? { ...n, properties: { models } } : n)) };
};

function makeFixtureSource(
  items: Record<string, { title: string; data: unknown; models?: FixtureModel[]; failFetch?: boolean }>,
): TemplateSource {
  const dataOf = (item: { data: unknown; models?: FixtureModel[] }) => withModels(item.data, item.models);
  return {
    async list() {
      return Object.entries(items).map(([path, item]) => ({
        path,
        title: item.title,
        hash: hashWorkflowData(dataOf(item)),
      }));
    },
    async fetch(path: string) {
      const item = items[path];
      if (!item || item.failFetch) throw new Error(`fetch failed: ${path}`);
      return new TextEncoder().encode(JSON.stringify(dataOf(item)));
    },
  };
}

const U = 'https://x.test/ae.safetensors';
const cleanups: (() => void)[] = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
});

function setupEnv() {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-official-'));
  const store = createFileStore(dir);
  cleanups.push(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const comfy = createFakeComfy('local');
  const engines = createEngineRegistry([comfy]);
  return { store, comfy, engines };
}

describe('wf_002_official', () => {
  it('wf_002_official_no_base_url: 주소 없는 엔진은 요청 없이 빈 목록', async () => {
    let called = 0;
    const src = createHttpTemplateSource('', (async () => {
      called++;
      return new Response('{}');
    }) as typeof fetch);
    expect(await src.list()).toEqual([]);
    await expect(src.fetch('a.json')).rejects.toMatchObject({ status: 404 });
    expect(called).toBe(0);
  });
  it('wf_002_official_states: judges all 5 states (new, deleted, update, modified, current)', async () => {
    const { store, comfy, engines } = setupEnv();
    const fixture: Record<string, { title: string; data: unknown }> = {
      'image/new.json': { title: 'New', data: VALID_WORKFLOW_A },
      'image/deleted.json': { title: 'Deleted', data: VALID_WORKFLOW_A },
      'image/update.json': { title: 'Update', data: VALID_WORKFLOW_A },
      'image/modified.json': { title: 'Modified', data: VALID_WORKFLOW_A },
      'image/current.json': { title: 'Current', data: VALID_WORKFLOW_A },
    };
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () => makeFixtureSource(fixture),
    });

    // Initially all 5 are 'new'
    const initial = await svc.list(comfy.id);
    expect(initial.every((x) => x.state === 'new')).toBe(true);

    // Sync 4 of them (leave 'new.json' unsynced)
    await svc.sync(comfy.id, ['image/deleted.json', 'image/update.json', 'image/modified.json', 'image/current.json']);

    // Mutate state:
    // 1. deleted.json -> user deletes file
    await comfy.removeWorkflow(`${OFFICIAL_DIR}/image/deleted.json`);
    // 2. update.json -> remote changes to B
    fixture['image/update.json'] = { title: 'Update', data: VALID_WORKFLOW_B };
    // 3. modified.json -> user edits file
    await comfy.writeWorkflow(`${OFFICIAL_DIR}/image/modified.json`, VALID_WORKFLOW_USER, true);
    // 4. current.json -> untouched, matches remote

    const after = await svc.list(comfy.id);
    const byPath = Object.fromEntries(after.map((x) => [x.path, x.state]));
    expect(byPath).toEqual({
      'image/new.json': 'new',
      'image/deleted.json': 'deleted',
      'image/update.json': 'update',
      'image/modified.json': 'modified',
      'image/current.json': 'current',
    });
  });

  it('wf_002_official_modified_preserved: saves official copy when user modified file', async () => {
    const { store, comfy, engines } = setupEnv();
    const fixture: Record<string, { title: string; data: unknown }> = {
      'image/flux.json': { title: 'Flux', data: VALID_WORKFLOW_A },
    };
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () => makeFixtureSource(fixture),
    });

    await svc.sync(comfy.id, ['image/flux.json']);
    await comfy.writeWorkflow(`${OFFICIAL_DIR}/image/flux.json`, VALID_WORKFLOW_USER, true);
    fixture['image/flux.json'] = { title: 'Flux', data: VALID_WORKFLOW_B };

    await svc.sync(comfy.id, ['image/flux.json']);

    // User's modified file is preserved
    const userFile = await comfy.readWorkflow(`${OFFICIAL_DIR}/image/flux.json`);
    expect(hashWorkflowData(userFile)).toBe(hashWorkflowData(VALID_WORKFLOW_USER));

    // Official latest copy is written
    const copyFile = await comfy.readWorkflow(`${OFFICIAL_DIR}/image/flux (공식 최신).json`);
    expect(hashWorkflowData(copyFile)).toBe(hashWorkflowData(VALID_WORKFLOW_B));
  });

  it('wf_002_official_rollback: restores previous files via Memento on sync failure', async () => {
    const { store, comfy, engines } = setupEnv();
    const fixture: Record<string, { title: string; data: unknown }> = {
      'image/first.json': { title: 'First', data: VALID_WORKFLOW_A },
      'image/second.json': { title: 'Second', data: VALID_WORKFLOW_A },
    };
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () => makeFixtureSource(fixture),
    });

    await svc.sync(comfy.id, ['image/first.json']);
    fixture['image/first.json'] = { title: 'First', data: VALID_WORKFLOW_B };

    // Make writeWorkflow fail on the second write
    const origWrite = comfy.writeWorkflow.bind(comfy);
    let calls = 0;
    comfy.writeWorkflow = async (path, data, overwrite) => {
      calls++;
      if (calls === 2) throw new Error('disk full');
      return origWrite(path, data, overwrite);
    };

    await expect(svc.sync(comfy.id, ['image/first.json', 'image/second.json'])).rejects.toThrow('disk full');

    // First file should be rolled back to VALID_WORKFLOW_A
    const firstAfter = await comfy.readWorkflow(`${OFFICIAL_DIR}/image/first.json`);
    expect(hashWorkflowData(firstAfter)).toBe(hashWorkflowData(VALID_WORKFLOW_A));
  });

  it('wf_002_official_path_invalid: rejects .. and absolute paths with workflow.pathInvalid', async () => {
    const { store, comfy, engines } = setupEnv();
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () => makeFixtureSource({}),
    });

    await expect(svc.sync(comfy.id, ['../evil.json'])).rejects.toMatchObject({
      status: 400,
      code: 'workflow.pathInvalid',
    });
    await expect(svc.sync(comfy.id, ['/etc/passwd'])).rejects.toMatchObject({
      status: 400,
      code: 'workflow.pathInvalid',
    });
  });

  it('wf_002_official_folder_clean_and_id: 0 bitten files in comfyui_official and id is <engine>:comfyui_official/...', async () => {
    const { store, comfy, engines } = setupEnv();
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () =>
        makeFixtureSource({
          'image/flux.json': { title: 'Flux', data: VALID_WORKFLOW_A },
        }),
    });

    await svc.sync(comfy.id, ['image/flux.json']);

    const rawList = await comfy.workflowFiles();
    const officialFiles = rawList.filter((w) => w.path.startsWith(`${OFFICIAL_DIR}/`));
    expect(officialFiles).toHaveLength(1);
    expect(officialFiles[0]?.path).toBe('comfyui_official/image/flux.json');

    const workflows = await listWorkflows({ engines });
    const ids = workflows.map((w) => w.id);
    expect(ids).toContain(`${comfy.id}:comfyui_official/image/flux.json`);
  });

  it('wf_002_official_routes: GET /api/engines/:id/official and POST /api/engines/:id/official/syncs', async () => {
    const { store, comfy, engines } = setupEnv();
    const server = createApp({
      engines,
      store,
      templateSourceFor: () =>
        makeFixtureSource({
          'image/flux.json': {
            title: 'Flux',
            data: VALID_WORKFLOW_A,
            models: [{ name: 'flux.safetensors', url: 'https://x.test/flux.safetensors', directory: 'checkpoints' }],
          },
        }),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => server.close());
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    const listRes = await fetch(`${base}/api/engines/${comfy.id}/official`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { path: string; state: string; models: unknown[] }[];
    expect(listBody).toHaveLength(1);
    expect(listBody[0]?.state).toBe('new');
    expect(listBody[0]?.models).toHaveLength(1);

    const syncRes = await fetch(`${base}/api/engines/${comfy.id}/official/syncs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paths: ['image/flux.json'] }),
    });
    expect(syncRes.status).toBe(200);
    const syncBody = (await syncRes.json()) as { path: string; state: string }[];
    expect(syncBody[0]?.state).toBe('current');
  });

  it('wf_002_official_thumb_route_serves_images_only', async () => {
    const { store, comfy, engines } = setupEnv();
    const png = new Uint8Array([137, 80, 78, 71]);
    const server = createApp({
      engines,
      store,
      templateSourceFor: () => ({
        list: async () => [],
        fetch: async (path) => {
          if (path !== 'flux-1.webp') throw new Error(`unexpected ${path}`);
          return png;
        },
      }),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => server.close());
    const addr = server.address();
    const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

    const ok = await fetch(`${base}/api/engines/${comfy.id}/official/thumb/flux-1.webp`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/webp');
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(png);
    // 워크플로 JSON 같은 다른 파일은 이 경로로 새지 않는다
    expect((await fetch(`${base}/api/engines/${comfy.id}/official/thumb/flux.json`)).status).toBe(400);
    expect((await fetch(`${base}/api/engines/nope/official/thumb/flux-1.webp`)).status).toBe(404);
  });

  // 실제 ComfyUI /templates/index.json 모양(줄임): 분류 → templates[], 모델은 이름 문자열, 내용 해시 없음.
  const REAL_INDEX = [
    {
      moduleName: 'default',
      title: 'Image',
      type: 'image',
      templates: [
        {
          name: 'image_z_image_turbo',
          title: 'Z-Image-Turbo: Text to Image',
          date: '2025-11-27',
          size: 20830591386,
          models: ['Z-Image-Turbo'],
          tags: ['Text to Image', 'Turbo'],
          mediaSubtype: 'webp',
          description: 'Fast text to image.',
          openSource: false,
          usage: 42,
        },
      ],
    },
  ];
  // 실제 워크플로처럼 받을 주소는 노드 properties.models에(서브그래프 안 포함) 있다.
  const ZI_WORKFLOW = {
    ...VALID_WORKFLOW_A,
    nodes: [
      {
        ...VALID_WORKFLOW_A.nodes[0],
        properties: {
          models: [{ name: 'ae.safetensors', url: 'https://huggingface.co/x/ae.safetensors', directory: 'vae' }],
        },
      },
    ],
    definitions: {
      subgraphs: [
        {
          nodes: [
            {
              id: 9,
              type: 'UNETLoader',
              properties: {
                models: [
                  {
                    name: 'zi.safetensors',
                    url: 'https://huggingface.co/x/zi.safetensors',
                    directory: 'diffusion_models',
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  };
  const KO_INDEX = [
    {
      title: '이미지',
      templates: [
        {
          name: 'image_z_image_turbo',
          title: 'Z-Image-Turbo: 텍스트로 이미지',
          description: '빠른 생성.',
        },
      ],
    },
  ];
  const realFetch = (async (url: string) =>
    String(url).endsWith('/templates/index.json')
      ? Response.json(REAL_INDEX)
      : String(url).endsWith('/templates/index.ko.json')
        ? Response.json(KO_INDEX)
        : new Response(JSON.stringify(ZI_WORKFLOW))) as unknown as typeof fetch;

  it('wf_002_official_reads_real_nested_index', async () => {
    const entries = await createHttpTemplateSource('http://engine.test', realFetch).list();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      path: 'image_z_image_turbo.json',
      title: 'Z-Image-Turbo: Text to Image',
    });
    expect(entries[0]?.hash).not.toBe('');
  });

  it('wf_002_official_card_carries_thumb_group_and_api_from_index', async () => {
    const [entry] = await createHttpTemplateSource('http://engine.test', realFetch).list();
    expect(entry?.card).toEqual({
      thumb: 'image_z_image_turbo-1.webp',
      group: 'Image',
      kind: 'image',
      description: 'Fast text to image.',
      api: true,
      usage: 42,
      tags: ['Text to Image', 'Turbo'],
      families: ['Z-Image-Turbo'],
      date: '2025-11-27',
      size: 20830591386,
      ko: {
        title: 'Z-Image-Turbo: 텍스트로 이미지',
        description: '빠른 생성.',
        group: '이미지',
      },
    });
  });

  it('wf_002_official_ko_index_is_optional: 번역이 없거나 실패해도 원문 목록은 그대로', async () => {
    const noKo = (async (url: string) =>
      String(url).endsWith('/templates/index.json')
        ? Response.json(REAL_INDEX)
        : new Response('', { status: 404 })) as unknown as typeof fetch;
    const [entry] = await createHttpTemplateSource('http://engine.test', noKo).list();
    expect(entry?.title).toBe('Z-Image-Turbo: Text to Image');
    expect(entry?.card?.ko).toBeUndefined();
  });

  it('wf_002_official_synced_template_lists_downloadable_models_and_stays_current', async () => {
    const { store, comfy, engines } = setupEnv();
    const svc = createOfficialService({
      engines,
      store,
      sourceFor: () => createHttpTemplateSource('http://engine.test', realFetch),
    });
    // 받기 전에도 원격 워크플로의 모델이 보인다
    const [before] = await svc.list(comfy.id);
    expect(before?.models.map((m) => m.name)).toEqual(['ae.safetensors', 'zi.safetensors']);
    await svc.sync(comfy.id, ['image_z_image_turbo.json']);
    const [item] = await svc.list(comfy.id);
    // 받은 뒤 다시 열어도 '업데이트 있음'에 머물지 않는다
    expect(item?.state).toBe('current');
    // 워크플로 안의 모델(서브그래프 포함)이 받을 주소·폴더와 함께 나온다
    expect(item?.models).toEqual([
      { name: 'ae.safetensors', url: 'https://huggingface.co/x/ae.safetensors', directory: 'vae', present: false },
      {
        name: 'zi.safetensors',
        url: 'https://huggingface.co/x/zi.safetensors',
        directory: 'diffusion_models',
        present: false,
      },
    ]);
  });

  it('wf_002_model_in_subfolder_counts_as_ready', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-official-'));
    const store = createFileStore(dir);
    cleanups.push(() => {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const comfy = createFakeComfy('local', { modelFiles: { vae: ['flux2/ae.safetensors'] } });
    const server = createApp({
      engines: createEngineRegistry([comfy]),
      store,
      templateSourceFor: () =>
        makeFixtureSource({
          'a.json': {
            title: 'A',
            data: VALID_WORKFLOW_A,
            models: [{ name: 'ae.safetensors', url: U, directory: 'vae' }],
          },
        }),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => server.close());
    const addr = server.address();
    const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
    const list = (await (await fetch(`${base}/api/engines/${comfy.id}/official`)).json()) as { models: unknown[] }[];
    expect(list[0]?.models).toEqual([
      { name: 'ae.safetensors', url: U, directory: 'vae', present: true, found: 'flux2/ae.safetensors' },
    ]);
  });

  it('wf_002_model_link_route_marks_renamed_file_ready', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-official-'));
    const store = createFileStore(dir);
    cleanups.push(() => {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const comfy = createFakeComfy('local', { modelFiles: { vae: ['moss-몰라.safetensors'] } });
    const server = createApp({
      engines: createEngineRegistry([comfy]),
      store,
      templateSourceFor: () =>
        makeFixtureSource({
          'a.json': {
            title: 'A',
            data: VALID_WORKFLOW_A,
            models: [{ name: 'ae.safetensors', url: U, directory: 'vae' }],
          },
        }),
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => server.close());
    const addr = server.address();
    const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
    const link = (file: string | null) =>
      fetch(`${base}/api/engines/${comfy.id}/model-links`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'ae.safetensors', file }),
      });
    const models = async () =>
      ((await (await fetch(`${base}/api/engines/${comfy.id}/official`)).json()) as { models: unknown[] }[])[0]?.models;

    expect(await models()).toEqual([{ name: 'ae.safetensors', url: U, directory: 'vae', present: false }]);
    expect((await link('moss-몰라.safetensors')).status).toBe(204);
    expect(await models()).toEqual([
      { name: 'ae.safetensors', url: U, directory: 'vae', present: true, linked: 'moss-몰라.safetensors' },
    ]);
    await link('gone.safetensors');
    expect(await models()).toEqual([
      { name: 'ae.safetensors', url: U, directory: 'vae', present: false, linked: 'gone.safetensors' },
    ]);
    await link(null);
    expect(await models()).toEqual([{ name: 'ae.safetensors', url: U, directory: 'vae', present: false }]);
    expect((await fetch(`${base}/api/engines/nope/model-links`, { method: 'PUT', body: '{}' })).status).toBe(404);
  });
});

describe('WF-002 공식 템플릿 조회 비용', () => {
  it('wf_002_official_list_reads_saved_files_and_remote_once_per_version', async () => {
    const { engines, store } = setupEnv();
    const comfy = engines.list()[0] as ReturnType<typeof createFakeComfy>;
    await comfy.writeWorkflow('comfyui_official/t3.json', VALID_WORKFLOW_A, true);
    const read: string[] = [];
    const original = comfy.readWorkflow;
    comfy.readWorkflow = (path) => {
      read.push(path);
      return original(path);
    };
    const items = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`t${i}.json`, { title: `t${i}`, data: VALID_WORKFLOW_A }]),
    );
    const fetched: string[] = [];
    const sourceFor = () => {
      const src = makeFixtureSource(items);
      return { ...src, fetch: (p: string) => (fetched.push(p), src.fetch(p)) };
    };
    const service = createOfficialService({ engines, store, sourceFor });
    const list = await service.list('local');
    await service.list('local');
    expect(read).toEqual(['comfyui_official/t3.json', 'comfyui_official/t3.json']);
    // 받지 않은 템플릿의 원격 워크플로는 버전마다 한 번만 읽는다
    expect(fetched).toHaveLength(19);
    expect(list.map((x) => x.path)).toEqual(Object.keys(items)); // 동시에 읽어도 순서는 그대로
    expect(list[3]?.state).toBe('current');
  });
});

describe('wf_002_fit_sizes', () => {
  it('wf_002_fit_sizes_from_workflow: 워크플로에 적힌 주소의 크기만, 모르는 것은 뺀다', async () => {
    const { store, comfy, engines } = setupEnv();
    const asked: string[] = [];
    const base = makeFixtureSource({
      'image/a.json': {
        title: 'A',
        data: VALID_WORKFLOW_A,
        models: [
          { name: 'big.safetensors', url: 'https://x.test/big.safetensors', directory: 'diffusion_models' },
          { name: 'odd.safetensors', url: 'https://x.test/odd.safetensors', directory: 'vae' },
        ],
      },
    });
    const source: TemplateSource = {
      ...base,
      sizeOf: async (url) => {
        asked.push(url);
        return url.endsWith('big.safetensors') ? 9e9 : undefined;
      },
    };
    const svc = createOfficialService({ engines, store, sourceFor: () => source });
    expect(await svc.sizes(comfy.id, 'image/a.json')).toEqual([
      { name: 'big.safetensors', directory: 'diffusion_models', size: 9e9 },
    ]);
    expect(asked.sort()).toEqual(['https://x.test/big.safetensors', 'https://x.test/odd.safetensors']);
    await expect(svc.sizes(comfy.id, 'image/none.json')).rejects.toMatchObject({ status: 404 });
  });
  it('wf_002_fit_sizes_head: HF는 x-linked-size, 아니면 content-length, https만', async () => {
    const src = createHttpTemplateSource('http://e.test', (async (_u: string, init?: RequestInit) => {
      expect(init?.method).toBe('HEAD');
      return new Response(null, { headers: { 'x-linked-size': '123' } });
    }) as typeof fetch);
    expect(await src.sizeOf?.('https://hf.test/a')).toBe(123);
    expect(await src.sizeOf?.('http://plain.test/a')).toBeUndefined();
  });
});
