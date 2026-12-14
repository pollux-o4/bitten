import { describe, expect, it } from 'vitest';
import { layoutOf } from './workflow-layout.ts';

describe('layoutOf', () => {
  it('wf_002_UI JSON에서 노드·연결·묶음 배치를 꺼낸다', () => {
    const l = layoutOf({
      nodes: [
        { id: 1, type: 'CheckpointLoaderSimple', pos: [0, 0], size: [300, 100], mode: 0 },
        {
          id: 2,
          type: 'KSampler',
          title: '샘플러',
          pos: { 0: 400, 1: 10 },
          size: { 0: 300, 1: 260 },
          mode: 4,
          bgcolor: '#353',
        },
      ],
      links: [
        [7, 1, 0, 2, 0, 'MODEL'],
        [8, 1, 1, 9, 0, 'CLIP'],
      ],
      groups: [{ title: '로드', bounding: [-10, -40, 340, 160], color: '#3f789e' }],
    });
    expect(l?.nodes[1]).toMatchObject({ id: '2', title: '샘플러', x: 400, w: 300, mode: 4, bgcolor: '#353' });
    expect(l?.links).toEqual([{ from: '1', to: '2', type: 'MODEL', fromSlot: 0, toSlot: 0 }]);
    expect(l?.groups[0]).toMatchObject({ title: '로드', w: 340 });
  });
  it('wf_002_API 형식이나 빈 그래프는 배치가 없다', () => {
    expect(layoutOf({ '3': { class_type: 'KSampler', inputs: {} } })).toBeUndefined();
    expect(layoutOf({ nodes: [] })).toBeUndefined();
  });
  it('wf_002_서브그래프는_정의_이름_위젯줄과_missing을_합친다', () => {
    const l = layoutOf(
      {
        nodes: [
          { id: 1, type: 'abc-uuid', pos: [0, 0] },
          { id: 2, type: 'Ghost', pos: [300, 0] },
        ],
        links: [],
        definitions: { subgraphs: [{ id: 'abc-uuid', name: '얼굴 보정' }] },
      },
      { '1': { widgets: [{ name: 'seed', value: 3 }] }, '2': { widgets: [], missing: true } },
    );
    expect(l?.nodes[0]).toMatchObject({ title: '얼굴 보정', subgraph: true, widgets: [{ name: 'seed', value: 3 }] });
    expect(l?.nodes[1]).toMatchObject({ title: 'Ghost', missing: true });
    expect(l?.nodes[1]?.widgets).toBeUndefined();
  });
});

describe('wf_002 서브그래프 안쪽', () => {
  const raw = {
    nodes: [{ id: 57, type: 'def-1', pos: [0, 0], size: [200, 100] }],
    links: [],
    definitions: {
      subgraphs: [
        {
          id: 'def-1',
          name: 'Text to Image',
          inputNode: { id: -10, bounding: [-300, 0, 120, 60] },
          outputNode: { id: -20, bounding: [600, 0, 120, 60] },
          inputs: [{ name: 'text', label: 'prompt', type: 'STRING' }],
          outputs: [{ name: 'IMAGE', type: 'IMAGE' }],
          nodes: [{ id: 27, type: 'CLIPTextEncode', pos: [0, 0], size: [300, 200] }],
          links: [
            { id: 1, origin_id: -10, origin_slot: 0, target_id: 27, target_slot: 0, type: 'STRING' },
            { id: 2, origin_id: 27, origin_slot: 0, target_id: -20, target_slot: 0, type: 'IMAGE' },
          ],
          groups: [],
        },
      ],
    },
  };

  it('wf_002_subgraph_inner: 인스턴스 경로로 안쪽 노드·경계 노드·연결을 만든다', () => {
    const l = layoutOf(raw, {
      '57': { widgets: [{ name: 'text', value: 'hi' }] },
      '57:27': { widgets: [{ name: 'text', value: 'hi' }] },
    });
    expect(l?.nodes[0]?.subgraph).toBe(true);
    expect(l?.nodes[0]?.widgets).toEqual([{ name: 'text', value: 'hi' }]);
    const sub = l?.subgraphs?.['57'];
    expect(sub?.name).toBe('Text to Image');
    expect(sub?.nodes.map((n) => n.id)).toEqual(['57:in', '57:out', '57:27']);
    expect(sub?.nodes[0]?.widgets).toEqual([{ name: 'prompt', value: 'STRING' }]);
    expect(sub?.nodes[2]?.widgets).toEqual([{ name: 'text', value: 'hi' }]);
    expect(sub?.links.map((x) => `${x.from}>${x.to}`)).toEqual(['57:in>57:27', '57:27>57:out']);
  });
});
