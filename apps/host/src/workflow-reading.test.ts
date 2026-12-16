import type { FrontendReader } from '@bitten/comfy';
import type { WorkflowReading } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './store.ts';
import { cachedReader, readWith } from './workflow-reading.ts';

const reading = (inputs: Record<string, unknown>, shape: string[] = []): WorkflowReading => ({
  prompt: { '1': { class_type: 'A', inputs } },
  notes: [],
  widgets: {},
  shape,
  special: [],
});

describe('ADR-0009 워크플로 읽기', () => {
  it('wf_002_입력 칸 구성이 바뀌는 값이면 다시 읽고, 사라진 칸의 값은 버릴 대상으로 알린다', async () => {
    const asked: unknown[] = [];
    const engine = {
      interpret: async (_: unknown, values?: Readonly<Record<string, unknown>>) => {
        asked.push(values);
        return values?.['1.mode'] === 'off'
          ? reading({ mode: 'off' }, ['1.mode'])
          : reading({ mode: 'on', 'mode.temp': 1, n: 1 }, ['1.mode']);
      },
    };
    expect((await readWith(engine, {}, { '1.n': 5, '1.mode': 'on' })).reading.prompt?.['1']?.inputs.mode).toBe('on');
    expect(asked).toHaveLength(1);
    const { reading: off, dropped } = await readWith(engine, {}, { '1.mode': 'off', '1.mode.temp': 2 });
    expect(asked.at(-1)).toEqual({ '1.mode': 'off' });
    expect(off.prompt?.['1']?.inputs).toEqual({ mode: 'off' });
    expect(dropped('1.mode.temp')).toBe(true);
    expect(dropped('1.mode')).toBe(false);
  });

  it('wf_002_group_read: 묶음 스위치는 엔진이 읽기 전 원본 mode로 얹고 값으로는 넘기지 않는다', async () => {
    const seen: unknown[] = [];
    const engine = {
      interpret: async (raw: unknown, values?: Readonly<Record<string, unknown>>) => {
        seen.push([raw, values]);
        return reading({});
      },
    };
    const raw = { nodes: [{ id: 1, pos: [0, 0], size: [10, 10], mode: 0 }], groups: [{ bounding: [-5, -5, 50, 50] }] };
    const out = await readWith(engine, raw, { 'group:0.on': false });
    expect((out.raw as typeof raw).nodes[0]?.mode).toBe(4);
    expect(seen).toEqual([[out.raw, undefined]]);
  });

  it('wf_002_읽은 결과는 저장해 두고 읽는 방식·워크플로·노드 정의·값이 바뀔 때만 다시 읽으며 실패는 남기지 않는다', async () => {
    let reads = 0;
    let fail = false;
    const inner: FrontendReader = {
      read: async () => {
        reads++;
        if (fail) throw new Error('꺼짐');
        return reading({});
      },
      close: async () => undefined,
    };
    const store = createMemoryStore();
    const req = { url: 'http://e', version: 'v1', workflow: { nodes: [] }, values: {} };
    await Promise.all([cachedReader(inner, store).read(req), cachedReader(inner, store).read(req)]);
    reads = 0;
    const reader = cachedReader(inner, store);
    await reader.read(req);
    expect(reads).toBe(0);
    for (const next of [
      { ...req, version: 'v2' },
      { ...req, values: { '1.a': 1 } },
      { ...req, workflow: { nodes: [1] } },
    ])
      await reader.read(next);
    expect(reads).toBe(3);
    fail = true;
    const other = { ...req, version: 'v3' };
    await expect(reader.read(other)).rejects.toThrow('꺼짐');
    fail = false;
    await reader.read(other);
    expect(reads).toBe(5);
    // 읽는 방식(화면 안 스크립트)이 바뀌면 같은 요청도 다시 읽는다.
    await cachedReader({ ...inner, method: 'new' }, store).read(req);
    expect(reads).toBe(6);
  });
});
