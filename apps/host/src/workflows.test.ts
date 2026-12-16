import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { CustomDto, JobDto, PlacementDto, WorkflowDetailDto, WorkflowDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import * as v from 'valibot';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

vi.mock('@bitten/domain', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@bitten/domain')>();
  if (typeof (mod as { readWorkflowFile?: unknown }).readWorkflowFile === 'function') return mod;
  return {
    ...mod,
    readWorkflowFile: (name: string, bytes: Uint8Array) => {
      if (!name.toLowerCase().endsWith('.json')) return undefined;
      try {
        const data = JSON.parse(Buffer.from(bytes).toString('utf8')) as Record<string, unknown>;
        if ('nodes' in data && Array.isArray(data.nodes)) return { workflow: data };
        if (Object.values(data).some((x) => typeof x === 'object' && x !== null && 'class_type' in x)) {
          return { prompt: data };
        }
        return undefined;
      } catch {
        return undefined;
      }
    },
  };
});

const GRAPH = {
  '1': { class_type: 'LoadImage', inputs: { image: 'x.png' } },
  '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '고양이' } },
  '7': { class_type: 'EmptyLatentImage', inputs: { width: 832, height: 1216, batch_size: 1 } },
  '8': { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 1, steps: 8, cfg: 1 } },
  '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
};

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

/** 가짜 엔진 + 인메모리 workflows/ + 받은 그래프 기록. */
function spy(id = 'a', initial: Record<string, unknown> = {}) {
  const base = createFakeComfy(id);
  const files = new Map<string, { data: unknown; modified: number }>(
    Object.entries(initial).map(([p, data]) => [p, { data, modified: 100 }]),
  );
  const graphs: Record<string, { inputs: Record<string, unknown> }>[] = [];
  const engine: ComfyPort = {
    ...base,
    workflowFiles: async () => [...files.entries()].map(([path, { modified }]) => ({ path, size: 10, modified })),
    readWorkflow: async (path) => {
      const f = files.get(path);
      if (!f) throw new Error(`not found: ${path}`);
      return f.data;
    },
    writeWorkflow: async (path, data, overwrite) => {
      if (!overwrite && files.has(path)) throw new Error('exists');
      files.set(path, { data, modified: 200 });
    },
    moveWorkflow: async (from, to) => {
      const f = files.get(from);
      if (!f) throw new Error(`not found: ${from}`);
      if (files.has(to)) throw new Error('exists');
      files.delete(from);
      files.set(to, f);
    },
    removeWorkflow: async (path) => {
      if (!files.delete(path)) throw new Error(`not found: ${path}`);
    },
    interpret: async (wf) => {
      const obj = wf as Record<string, unknown>;
      if (obj && typeof obj === 'object' && 'bad' in obj) throw new Error('unsupported node');
      return { ...READ, prompt: obj as never, labels: { '8.steps': { label: 'Steps', hint: 'Sampling steps' } } };
    },
    submitGraph: async (g) => {
      graphs.push(g as never);
      return base.submitGraph(g);
    },
  };
  return { engine, graphs, files };
}

const READ = { notes: [], widgets: {}, shape: [], special: [] };

async function start(engines: ComfyPort[]) {
  const store = createMemoryStore();
  let r = 0;
  const server = createApp({ engines: createEngineRegistry(engines), store, now: () => 1, random: () => (r += 0.1) });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const importBytes = (name: string, bytes: Uint8Array, engine?: string) => {
    const q = new URLSearchParams({ name, ...(engine ? { engine } : {}) });
    return fetch(`${base}/api/workflows/imports?${q}`, { method: 'POST', body: bytes as never });
  };
  return { store, call, importBytes };
}

describe('WF-002 워크플로', () => {
  it('wf_002_실행은 연결한 모델 파일로 바꿔 보내고 원본 워크플로는 그대로', async () => {
    const graph = { '1': { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } } };
    const { engine, graphs, files } = spy('a', { 'x.json': graph });
    const { call } = await start([engine]);
    await call('PUT', '/api/engines/a/model-links', { name: 'ae.safetensors', file: 'mine/ae-v2.safetensors' });
    const id = encodeURIComponent('a:x.json');
    expect((await call('POST', `/api/workflows/${id}/runs`, { values: {} })).status).toBe(200);
    expect(graphs[0]?.['1']?.inputs.vae_name).toBe('mine/ae-v2.safetensors');
    expect(files.get('x.json')?.data).toEqual(graph);
  });

  it('wf_002_목록은 모든 엔진의 .json을 모으고 상세는 옵션·묶음, 변환 실패는 지도만 싣고 blocked', async () => {
    const { engine: a } = spy('a', { 'sub/portrait.json': GRAPH, 'readme.txt': 'hi' });
    const { engine: b } = spy('b', { 'broken.json': { bad: true } });
    const { call } = await start([a, b]);

    const list = v.parse(v.array(WorkflowDto), await (await call('GET', '/api/workflows')).json());
    expect(list.map((w) => w.id)).toEqual(['a:sub/portrait.json', 'b:broken.json']);

    const detail = v.parse(
      WorkflowDetailDto,
      await (await call('GET', `/api/workflows/${encodeURIComponent('a:sub/portrait.json')}`)).json(),
    );
    expect(detail.options.map((o) => o.key)).toContain('8.steps');
    expect(detail.options.find((o) => o.key === '8.steps')?.label).toBe('Steps');
    expect(detail.groups.map((g) => g.stage)).toEqual(['input', 'condition', 'sample', 'output']);

    const bad = v.parse(
      WorkflowDetailDto,
      await (await call('GET', `/api/workflows/${encodeURIComponent('b:broken.json')}`)).json(),
    );
    expect(bad.blocked).toBe('unsupported node');
    expect(bad.options).toEqual([]);
  });

  it('wf_002_가져오기_이름바꾸기_삭제와_중복_409', async () => {
    const { engine } = spy('a');
    const { call, importBytes } = await start([engine]);
    const bytes = new TextEncoder().encode(JSON.stringify(GRAPH));

    const res = await importBytes('인물.json', bytes);
    expect(res.status).toBe(200);
    const wf = v.parse(WorkflowDetailDto, await res.json());
    expect(wf.id).toBe('a:인물.json');

    expect((await importBytes('인물.json', bytes)).status).toBe(409);
    expect((await importBytes('bad.json', new TextEncoder().encode('{}'))).status).toBe(400);

    const renamed = v.parse(
      WorkflowDetailDto,
      await (await call('PATCH', `/api/workflows/${encodeURIComponent(wf.id)}`, { name: '초상화' })).json(),
    );
    expect(renamed.id).toBe('a:초상화.json');

    expect((await call('DELETE', `/api/workflows/${encodeURIComponent(renamed.id)}`)).status).toBe(204);
    expect((await call('GET', `/api/workflows/${encodeURIComponent(renamed.id)}`)).status).toBe(404);
  });

  it('wf_002_복제는 같은 폴더에 복사본 번호를 붙이고, 폴더 옮기기·상위 경로는 400', async () => {
    const { engine, files } = spy('a', { 'sub/인물.json': GRAPH });
    const { call } = await start([engine]);
    const id = encodeURIComponent('a:sub/인물.json');

    const one = v.parse(WorkflowDetailDto, await (await call('POST', `/api/workflows/${id}/copies`)).json());
    const two = v.parse(WorkflowDetailDto, await (await call('POST', `/api/workflows/${id}/copies`)).json());
    expect([one.id, two.id]).toEqual(['a:sub/인물 복사본.json', 'a:sub/인물 복사본 2.json']);
    expect(files.get('sub/인물 복사본.json')?.data).toEqual(GRAPH);

    const moved = v.parse(
      WorkflowDetailDto,
      await (await call('PATCH', `/api/workflows/${id}`, { folder: '' })).json(),
    );
    expect(moved.id).toBe('a:인물.json');
    expect((await call('PATCH', `/api/workflows/${encodeURIComponent(moved.id)}`, { folder: '../x' })).status).toBe(
      400,
    );
  });

  it('wf_002_폴더 이름을 바꾸면 하위 파일과 커스텀이 따라가고, 겹치면 아무것도 안 바꾸며, 지우면 그 폴더만 사라진다', async () => {
    const { engine, files } = spy('a', {
      'old/x.json': GRAPH,
      'old/x.json.bak': GRAPH,
      'old/sub/y.json': GRAPH,
      'older/z.json': GRAPH,
      'busy/x.json': GRAPH,
    });
    const { call } = await start([engine]);
    const url = '/api/workflow-folders';
    const custom = v.parse(
      CustomDto,
      await (await call('POST', '/api/customs', { workflow: 'a:old/x.json', name: 'c' })).json(),
    );

    const before = [...files.keys()];
    expect((await call('PATCH', url, { from: 'old', to: 'busy' })).status).toBe(409);
    expect([...files.keys()]).toEqual(before);
    for (const to of ['../x', '', 'a//b', 'old/in']) {
      expect((await call('PATCH', url, { from: 'old', to })).status).toBe(400);
    }
    expect((await call('PATCH', url, { from: 'none', to: 'x' })).status).toBe(404);

    expect((await call('PATCH', url, { from: 'old', to: 'new' })).status).toBe(204);
    expect([...files.keys()].sort()).toEqual([
      'busy/x.json',
      'new/sub/y.json',
      'new/x.json',
      'new/x.json.bak',
      'older/z.json',
    ]);
    const customs = v.parse(v.array(CustomDto), await (await call('GET', '/api/customs')).json());
    expect(customs.find((c) => c.id === custom.id)?.workflow).toBe('a:new/x.json');

    expect((await call('DELETE', `${url}?path=new`)).status).toBe(204);
    expect([...files.keys()].sort()).toEqual(['busy/x.json', 'new/x.json.bak', 'older/z.json']);
    expect((await call('DELETE', url)).status).toBe(400);
    expect(files.size).toBe(3);
  });

  it('wf_002_새 폴더는 고른 워크플로를 모두 담거나, 이름이 겹치면 하나도 옮기지 않는다', async () => {
    const { engine, files } = spy('a', { 'x.json': GRAPH, 'p/y.json': GRAPH, 'q/y.json': GRAPH });
    const { call } = await start([engine]);
    const create = (...paths: string[]) =>
      call('POST', '/api/workflow-folders', { path: 'new', workflows: paths.map((p) => `a:${p}`) });
    const before = [...files.keys()];
    expect((await create('x.json', 'p/y.json', 'q/y.json')).status).toBe(409);
    expect((await create()).status).toBe(400);
    expect([...files.keys()]).toEqual(before);
    expect((await create('x.json', 'p/y.json')).status).toBe(204);
    expect([...files.keys()].sort()).toEqual(['new/x.json', 'new/y.json', 'q/y.json']);
  });

  it('wf_002_새 폴더는 고른 엔진의 파일만 옮긴다', async () => {
    const a = spy('a', { 'x.json': GRAPH, 'y.json': GRAPH });
    const b = spy('b', { 'x.json': GRAPH, 'y.json': GRAPH });
    const { call } = await start([a.engine, b.engine]);
    const res = await call('POST', '/api/workflow-folders', { path: 'new', workflows: ['a:x.json', 'b:y.json'] });
    expect(res.status).toBe(204);
    expect([...a.files.keys()].sort()).toEqual(['new/x.json', 'y.json']);
    expect([...b.files.keys()].sort()).toEqual(['new/y.json', 'x.json']);
  });

  it('wf_002_폴더 이름 바꾸기가 중간에 막히면 옮긴 파일을 되돌린다', async () => {
    const { engine, files } = spy('a', { 'old/x.json': GRAPH, 'old/y.json': GRAPH });
    const move = engine.moveWorkflow;
    engine.moveWorkflow = async (from, to) => {
      if (from === 'old/y.json') throw new Error('disk');
      return move(from, to);
    };
    const { call } = await start([engine]);
    expect((await call('PATCH', '/api/workflow-folders', { from: 'old', to: 'new' })).status).toBe(502);
    expect([...files.keys()].sort()).toEqual(['old/x.json', 'old/y.json']);
  });

  it('wf_002_같은 파일을 보는 엔진이 둘이어도 폴더 동작은 한 번만 건다', async () => {
    const { engine } = spy('a', { 'old/x.json': GRAPH });
    const { call } = await start([engine, { ...engine, id: 'b' }]);
    expect((await call('PATCH', '/api/workflow-folders', { from: 'old', to: 'new' })).status).toBe(204);
    expect((await call('DELETE', '/api/workflow-folders?path=new')).status).toBe(204);
  });

  it('wf_002_UI 형식 워크플로는 상세에 노드 배치를 싣는다', async () => {
    const ui = { nodes: [{ id: 1, type: 'KSampler', pos: [10, 20], size: [300, 200] }], links: [] };
    const { engine } = spy('a', { 'ui.json': ui });
    engine.interpret = async () => ({ ...READ, prompt: GRAPH as never });
    const { call } = await start([engine]);
    const d = v.parse(
      WorkflowDetailDto,
      await (await call('GET', `/api/workflows/${encodeURIComponent('a:ui.json')}`)).json(),
    );
    expect(d.layout?.nodes[0]).toMatchObject({ id: '1', type: 'KSampler', x: 10, w: 300 });
  });

  it('wf_003_정리_제안은_파일을_안바꾸고_저장은_원본을_bak에_남기며_그사이_바뀌면_409', async () => {
    const ui = {
      nodes: [
        { id: 1, type: 'A', pos: [500, 0], size: [100, 50] },
        { id: 2, type: 'B', pos: [0, 0], size: [100, 50], widgets_values: [7] },
      ],
      links: [[1, 1, 0, 2, 0, 'IMAGE']],
    };
    const { engine, files } = spy('a', { 'ui.json': ui });
    engine.interpret = async () => ({ ...READ, prompt: GRAPH as never });
    const { call } = await start([engine]);
    const id = encodeURIComponent('a:ui.json');
    const p = v.parse(PlacementDto, await (await call('GET', `/api/workflows/${id}/arrangement`)).json());
    expect((p.nodes['1'] ?? [0])[0]).toBeLessThan((p.nodes['2'] ?? [0])[0]);
    expect(files.get('ui.json')?.data).toBe(ui);

    const opened = v.parse(WorkflowDetailDto, await (await call('GET', `/api/workflows/${id}`)).json());
    expect(
      (await call('PUT', `/api/workflows/${id}/layout`, { modified: opened.modified + 1, placement: p })).status,
    ).toBe(409);
    const saved = v.parse(
      WorkflowDetailDto,
      await (await call('PUT', `/api/workflows/${id}/layout`, { modified: opened.modified, placement: p })).json(),
    );
    expect(saved.layout?.nodes.find((n) => n.id === '2')?.x).toBe(p.nodes['2']?.[0]);
    expect(files.get('ui.json.bak')?.data).toBe(ui);
    expect((files.get('ui.json')?.data as typeof ui | undefined)?.nodes[1]?.widgets_values).toEqual([7]);
  });

  it('wf_003_편집_저장은_기본값을_ComfyUI가_직렬화한_widgets_values로_그_노드에만_쓴다', async () => {
    const ui = {
      nodes: [
        { id: 1, type: 'A', pos: [0, 0], size: [100, 50], widgets_values: [1, 'x'] },
        { id: 2, type: 'B', pos: [200, 0], size: [100, 50], widgets_values: [7] },
      ],
      links: [],
    };
    const { engine, files } = spy('a', { 'ui.json': ui });
    engine.interpret = async () => ({ ...READ, prompt: GRAPH as never });
    const asked: unknown[] = [];
    engine.widgetValues = async (_wf, values) => {
      asked.push(values);
      return { '1': [5, 'x'] };
    };
    const { call } = await start([engine]);
    const id = encodeURIComponent('a:ui.json');
    const opened = v.parse(WorkflowDetailDto, await (await call('GET', `/api/workflows/${id}`)).json());
    const placement = { nodes: { '2': [300, 10] as [number, number] }, groups: [] };
    const res = await call('PUT', `/api/workflows/${id}/layout`, {
      modified: opened.modified,
      placement,
      values: { '1.steps': 5 },
    });
    expect(res.status).toBe(200);
    expect(asked).toEqual([{ '1.steps': 5 }]);
    const out = files.get('ui.json')?.data as typeof ui;
    expect(out.nodes[0]?.widgets_values).toEqual([5, 'x']);
    expect(out.nodes[1]).toMatchObject({ pos: [300, 10], widgets_values: [7] });
    expect(files.get('ui.json.bak')?.data).toBe(ui);
  });

  it('wf_002_엔진이 알려 준 콤보 선택지를 옵션에 싣는다', async () => {
    const { engine } = spy('a', { 'p.json': GRAPH });
    engine.interpret = async () => ({ ...READ, prompt: GRAPH as never, choices: { '1.image': ['x.png', 'y.png'] } });
    const { call } = await start([engine]);
    const d = v.parse(
      WorkflowDetailDto,
      await (await call('GET', `/api/workflows/${encodeURIComponent('a:p.json')}`)).json(),
    );
    expect(d.options.find((o) => o.key === '1.image')?.choices).toEqual(['x.png', 'y.png']);
    expect(d.options.find((o) => o.key === '8.steps')?.choices).toBeUndefined();
  });

  it('wf_002_실행하면_값과_새_시드로_해당_엔진에_넣는다', async () => {
    const { engine, graphs } = spy('a', { '인물.json': GRAPH });
    const { call } = await start([engine]);
    const id = encodeURIComponent('a:인물.json');
    const jobs = v.parse(
      v.array(JobDto),
      await (await call('POST', `/api/workflows/${id}/runs`, { values: { '8.steps': 20 }, count: 2 })).json(),
    );
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ workflow: 'a:인물.json', prompt: '고양이', width: 832, height: 1216 });
    // 실행 기록: 보낸 값만 남아 「이 값으로」 다시 채울 수 있다.
    expect(jobs.map((j) => j.values)).toEqual([{ '8.steps': 20 }, { '8.steps': 20 }]);
    expect(graphs.map((g) => g['8']?.inputs.steps)).toEqual([20, 20]);
    expect(graphs[0]?.['8']?.inputs.seed).not.toBe(graphs[1]?.['8']?.inputs.seed);
  });

  it('wf_002_이름_바꾸기_대상_경로가_이미_있으면_409를_돌려준다', async () => {
    const { engine } = spy('a', { 'first.json': GRAPH, 'second.json': GRAPH });
    const { call } = await start([engine]);
    const res = await call('PATCH', `/api/workflows/${encodeURIComponent('a:first.json')}`, { name: 'second' });
    expect(res.status).toBe(409);
  });
});

describe('CUS-001 커스텀', () => {
  it('cus_001_고정값 위에 노출 옵션만 덮고, 노출 밖 키는 400, 워크플로 삭제 후 실행은 404', async () => {
    const { engine, graphs } = spy('a', { 'w.json': GRAPH });
    const { call } = await start([engine]);
    const wfId = 'a:w.json';
    const c = v.parse(
      CustomDto,
      await (await call('POST', '/api/customs', { workflow: wfId, name: '빠른 인물', exposed: ['5.text'] })).json(),
    );
    await call('PATCH', `/api/customs/${c.id}`, { values: { '8.cfg': 2.5, '8.seed': 7 } });
    const ok = await call('POST', `/api/customs/${c.id}/runs`, { values: { '5.text': '강아지' } });
    const [cj] = v.parse(v.array(JobDto), await ok.json());
    expect(cj).toMatchObject({ custom: c.id, model: '빠른 인물' });
    expect(cj?.values).toBeUndefined(); // 커스텀 값은 커스텀이 가진다
    expect(graphs[0]?.['8']?.inputs).toMatchObject({ cfg: 2.5, seed: 7 });
    expect(graphs[0]?.['5']?.inputs.text).toBe('강아지');
    expect((await call('POST', `/api/customs/${c.id}/runs`, { values: { '8.cfg': 9 } })).status).toBe(400);
    expect((await call('POST', '/api/customs', { workflow: wfId, name: 'x', exposed: ['8.model'] })).status).toBe(400);

    await call('DELETE', `/api/workflows/${encodeURIComponent(wfId)}`);
    expect((await call('POST', `/api/customs/${c.id}/runs`, {})).status).toBe(404);
  });
});

describe('SEC-001 비밀 칸', () => {
  it('sec_001_wiring 상세 응답과 실행 기록에 키가 없고 실행에는 파일 키가 그대로 쓰인다', async () => {
    const graph = {
      '3': { class_type: 'Api', inputs: { api_key: 'sk-file', text: 'cat' } },
      '9': { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'x' } },
    };
    const { engine, graphs } = spy('a', { 'x.json': graph });
    const { call, store } = await start([engine]);
    const id = encodeURIComponent('a:x.json');
    const body = await (await call('GET', `/api/workflows/${id}`)).text();
    expect(body).not.toContain('sk-file');
    expect(v.parse(WorkflowDetailDto, JSON.parse(body)).options.find((o) => o.key === '3.api_key')?.secret).toBe('set');
    await call('POST', `/api/workflows/${id}/runs`, { values: { '3.text': 'dog' } });
    expect(graphs[0]?.['3']?.inputs.api_key).toBe('sk-file');
    await call('POST', `/api/workflows/${id}/runs`, { values: { '3.api_key': 'sk-new' } });
    expect(graphs[1]?.['3']?.inputs.api_key).toBe('sk-new');
    expect(JSON.stringify(store.listJobs())).not.toContain('sk-');
  });
});
