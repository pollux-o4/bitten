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
    expect(l?.links).toEqual([{ from: '1', to: '2', type: 'MODEL' }]);
    expect(l?.groups[0]).toMatchObject({ title: '로드', w: 340 });
  });
  it('wf_002_API 형식이나 빈 그래프는 배치가 없다', () => {
    expect(layoutOf({ '3': { class_type: 'KSampler', inputs: {} } })).toBeUndefined();
    expect(layoutOf({ nodes: [] })).toBeUndefined();
  });
});
