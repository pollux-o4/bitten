import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { CustomDto, JobDto, WorkflowDetailDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createMemoryStore } from './store.ts';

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

/** 가짜 엔진 + 받은 그래프·업로드 기록. */
function spy(id = 'a') {
  const base = createFakeComfy(id);
  const graphs: Record<string, { inputs: Record<string, unknown> }>[] = [];
  const engine: ComfyPort = {
    ...base,
    submitGraph: async (g) => {
      graphs.push(g as never);
      return base.submitGraph(g);
    },
  };
  return { engine, graphs };
}

async function start(engines: ComfyPort[]) {
  const store = createMemoryStore();
  let r = 0;
  const server = createApp({ engines, store, now: () => 1, random: () => (r += 0.1) });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { store, call };
}

describe('WF-002 워크플로', () => {
  it('wf_002_가져오면 옵션·묶음을 돌려주고, API 형식이 아니면 400', async () => {
    const { call } = await start([spy().engine]);
    const res = await call('POST', '/api/workflows', { name: '인물', graph: GRAPH });
    const wf = v.parse(WorkflowDetailDto, await res.json());
    expect(wf.options.map((o) => o.key)).toContain('8.steps');
    expect(wf.groups.map((g) => g.stage)).toEqual(['input', 'condition', 'sample', 'output']);
    expect((await call('POST', '/api/workflows', { name: 'ui', graph: { nodes: [] } })).status).toBe(400);
  });

  it('wf_002_세부 값을 바꾸고 실행하면 그 값과 새 시드로 엔진에 넣는다', async () => {
    const { engine, graphs } = spy();
    const { call } = await start([engine]);
    const wf = v.parse(
      WorkflowDetailDto,
      await (await call('POST', '/api/workflows', { name: '인물', graph: GRAPH })).json(),
    );
    await call('PATCH', `/api/workflows/${wf.id}`, { values: { '8.steps': 20 } });
    const jobs = v.parse(
      v.array(JobDto),
      await (await call('POST', `/api/workflows/${wf.id}/run`, { count: 2 })).json(),
    );
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ workflow: wf.id, prompt: '고양이', width: 832, height: 1216 });
    expect(graphs.map((g) => g['8']?.inputs.steps)).toEqual([20, 20]);
    expect(graphs[0]?.['8']?.inputs.seed).not.toBe(graphs[1]?.['8']?.inputs.seed);
  });
});

describe('CUS-001 커스텀', () => {
  it('cus_001_고정값 위에 노출 옵션만 덮고, 노출 밖 키는 400', async () => {
    const { engine, graphs } = spy();
    const { call } = await start([engine]);
    const wf = v.parse(
      WorkflowDetailDto,
      await (await call('POST', '/api/workflows', { name: 'w', graph: GRAPH })).json(),
    );
    const c = v.parse(
      CustomDto,
      await (await call('POST', '/api/customs', { workflow: wf.id, name: '빠른 인물', exposed: ['5.text'] })).json(),
    );
    await call('PATCH', `/api/customs/${c.id}`, { values: { '8.cfg': 2.5, '8.seed': 7 } });
    const ok = await call('POST', `/api/customs/${c.id}/run`, { values: { '5.text': '강아지' } });
    expect(v.parse(v.array(JobDto), await ok.json())[0]).toMatchObject({ custom: c.id, model: '빠른 인물' });
    expect(graphs[0]?.['8']?.inputs).toMatchObject({ cfg: 2.5, seed: 7 });
    expect(graphs[0]?.['5']?.inputs.text).toBe('강아지');
    expect((await call('POST', `/api/customs/${c.id}/run`, { values: { '8.cfg': 9 } })).status).toBe(400);
    expect((await call('POST', '/api/customs', { workflow: wf.id, name: 'x', exposed: ['8.model'] })).status).toBe(400);
  });

  it('cus_001_이미지 옵션은 고른 엔진에 올린 이름이 들어간다', async () => {
    const { engine, graphs } = spy();
    const { store, call } = await start([engine]);
    const png = new Uint8Array(33);
    png.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
    new DataView(png.buffer).setUint32(16, 64);
    new DataView(png.buffer).setUint32(20, 64);
    await store.saveImage('up-a', png);
    const wf = v.parse(
      WorkflowDetailDto,
      await (await call('POST', '/api/workflows', { name: 'w', graph: GRAPH })).json(),
    );
    const c = v.parse(
      CustomDto,
      await (await call('POST', '/api/customs', { workflow: wf.id, name: 'e', exposed: ['1.image'] })).json(),
    );
    const res = await call('POST', `/api/customs/${c.id}/run`, { values: { '1.image': { upload: 'up-a' } } });
    expect(v.parse(v.array(JobDto), await res.json())[0]?.sourceId).toBe('up-a');
    expect(graphs[0]?.['1']?.inputs.image).toBe('bitten/up-a.png');
  });

  it('cus_001_다음 엔진으로 넘어간다(앞 엔진이 그래프를 거절)', async () => {
    const bad: ComfyPort = {
      ...createFakeComfy('a'),
      submitGraph: async () => Promise.reject(new Error('missing model')),
    };
    const good = spy('b');
    const { call } = await start([bad, good.engine]);
    const wf = v.parse(
      WorkflowDetailDto,
      await (await call('POST', '/api/workflows', { name: 'w', graph: GRAPH })).json(),
    );
    const jobs = v.parse(v.array(JobDto), await (await call('POST', `/api/workflows/${wf.id}/run`, {})).json());
    expect(jobs[0]?.engine).toBe('b');
  });
});
