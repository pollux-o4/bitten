import { describe, expect, it } from 'vitest';
import { applyWidgetValues } from './workflow-defaults.ts';

const SUB = 'aaaa-bbbb';
const raw = {
  nodes: [
    { id: 3, type: 'KSampler', pos: [0, 0], widgets_values: [1, 'fixed', 8, 1] },
    { id: 57, type: SUB, widgets_values: ['box'] },
  ],
  links: [[1, 3, 0, 57, 0, 'MODEL']],
  extra: { ds: { scale: 1 } },
  definitions: { subgraphs: [{ id: SUB, nodes: [{ id: 27, type: 'CLIPTextEncode', widgets_values: ['old'] }] }] },
};

describe('WF-003 기본값 저장', () => {
  it('wf_003_기본값은_그_노드의_widgets_values만_바꾸고_나머지_JSON은_그대로', () => {
    const out = applyWidgetValues(raw, { '3': [1, 'fixed', 20, 1] }) as typeof raw;
    expect(out.nodes[0]?.widgets_values).toEqual([1, 'fixed', 20, 1]);
    expect(out.nodes[1]).toBe(raw.nodes[1]);
    expect(out.links).toBe(raw.links);
    expect(out.extra).toBe(raw.extra);
    expect(raw.nodes[0]?.widgets_values).toEqual([1, 'fixed', 8, 1]);
  });

  it('wf_003_서브그래프_안쪽_노드는_정의의_노드에_쓴다', () => {
    const out = applyWidgetValues(raw, { '57:27': ['new'] }) as typeof raw;
    expect(out.definitions.subgraphs[0]?.nodes[0]?.widgets_values).toEqual(['new']);
    expect(out.nodes).toEqual(raw.nodes);
  });

  it('wf_003_모르는_노드_경로는_무시', () => {
    expect(applyWidgetValues(raw, { '99': [1], '57:99': [2] })).toEqual(raw);
  });
});
