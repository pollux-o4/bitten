import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { fieldParts, groupOfNodes, isWideOption, nodeOrder, sectionsOf } from './workflowSections';

const opt = (node: string, input: string, kind: WorkflowOptionDto['kind'] = 'number') =>
  ({ key: `${node}.${input}`, node, input, type: 'T', kind, value: 0 }) as WorkflowOptionDto;
const node = (id: string, x: number, y: number) => ({ id, type: 'T', title: `N${id}`, x, y, w: 100, h: 50, mode: 0 });
const layout: WorkflowLayoutDto = {
  nodes: [node('1', 500, 10), node('2', 10, 10), node('3', 20, 200), node('4', 900, 900)],
  links: [],
  groups: [
    { title: '뒤', x: 400, y: 0, w: 300, h: 300 },
    { title: '앞', x: 0, y: 0, w: 300, h: 400 },
  ],
};

describe('workflowSections', () => {
  it('wf_002_노드는_담는_묶음으로', () => {
    expect([...groupOfNodes(layout)]).toEqual([
      ['1', 0],
      ['2', 1],
      ['3', 1],
      ['4', -1],
    ]);
  });
  it('wf_002_주요값_먼저_묶음은_읽는순서_묶음밖은_끝', () => {
    const s = sectionsOf(
      [
        opt('1', 'cfg'),
        opt('3', 'steps'),
        opt('2', 'seed'),
        opt('2', 'text', 'text'),
        opt('2', 'width'),
        opt('4', 'x'),
        { ...opt('2', 'image', 'image'), choices: ['a.png'] },
      ],
      layout,
    );
    expect(s.map((x) => [x.title, x.nodes.map((n) => n.title)])).toEqual([
      ['주요 값', ['']],
      ['앞', ['N2', 'N3']],
      ['뒤', ['N1']],
      ['묶음 밖', ['N4']],
    ]);
    expect(s[0]?.nodes[0]?.options.map((o) => o.input)).toEqual(['seed', 'text', 'image']);
  });
  it('wf_002_배치없으면_한칸', () => {
    expect(sectionsOf([opt('9', 'cfg'), opt('2', 'steps')]).map((x) => [x.title, x.nodes.map((n) => n.id)])).toEqual([
      ['설정', ['2', '9']],
    ]);
  });
});

describe('workflowSections 칸 규칙', () => {
  it('wf_002_이미지는_썸네일_긴_이름만_한줄_노드순서는_주요값부터', () => {
    const img = opt('5', 'image', 'image');
    expect(fieldParts([img, opt('5', 'cfg')]).map((p) => [p.kind, p.options.length])).toEqual([
      ['thumbs', 1],
      ['fields', 1],
    ]);
    expect(isWideOption({ ...opt('1', 'm', 'text'), value: 'x'.repeat(30), choices: ['a'] })).toBe(true);
    expect(isWideOption({ ...opt('1', 'm', 'text'), value: 'short', choices: ['a'] })).toBe(false);
    expect(isWideOption(opt('1', 'sigmas', 'text'))).toBe(true);
    const s = sectionsOf([opt('1', 'cfg'), opt('2', 'seed'), opt('3', 'steps')], layout);
    expect(nodeOrder(s)).toEqual(['2', '3', '1']);
  });
});
