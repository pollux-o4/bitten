import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { groupOfNodes } from './mapGroups';
import { fieldParts, nodeOrder, sectionsOf } from './workflowSections';

const ROLES: Partial<Record<string, WorkflowOptionDto['role']>> = {
  ...{ image: 'image', text: 'prompt', prompt: 'prompt', seed: 'seed', unet_name: 'model' },
  ...{ width: 'size', height: 'size', steps: 'sampling', cfg: 'sampling' },
};
const opt = (node: string, input: string, kind: WorkflowOptionDto['kind'] = 'number') =>
  ({
    key: `${node}.${input}`,
    node,
    input,
    type: 'T',
    kind,
    value: 0,
    role: ROLES[input] ?? 'etc',
  }) as WorkflowOptionDto;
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
  it('wf_002_group_hosted: 지도에 제 노드가 없는 칸은 그 칸을 그리는 노드(위젯 from) 아래에 선다', () => {
    const host = { ...node('2', 10, 10), title: '우회기', widgets: [{ name: 'on', from: 'group:1', value: true }] };
    const nodes = sectionsOf([opt('group:1', 'on', 'boolean')], { ...layout, nodes: [host] }).flatMap((s) => s.nodes);
    expect(nodes.map((n) => [n.id, n.title])).toEqual([['2', '우회기']]);
  });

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
    expect(s[0]?.nodes[0]?.options.map((o) => o.input)).toEqual(['image', 'text', 'seed']);
  });
  it('wf_002_부정_프롬프트는_주요값_끝', () => {
    const s = sectionsOf([
      { ...opt('1', 'text', 'text'), role: 'negative' },
      opt('2', 'seed'),
      opt('3', 'prompt', 'text'),
    ]);
    expect(s[0]?.nodes[0]?.options.map((o) => o.key)).toEqual(['3.prompt', '2.seed', '1.text']);
  });
  it('wf_002_묶음밖이_많으면_용도별_서브그래프_안쪽은_상자의_묶음', () => {
    const s = sectionsOf(
      [
        opt('4:1', 'a'),
        { ...opt('4:2', 'unet_name', 'text'), type: 'UNETLoader' },
        ...['steps', 'cfg', 'denoise', 'scheduler'].map((x) => opt('4:3', x)),
        ...['width', 'height', 'batch_size'].map((x) => opt('4:4', x)),
        opt('2:1', 'b'),
      ],
      layout,
    );
    expect(s.map((x) => [x.title, x.nodes.map((n) => n.id)])).toEqual([
      ['앞', ['2:1']],
      ['모델', ['4:2']],
      ['크기', ['4:4']],
      ['샘플링', ['4:3']],
      ['기타', ['4:1']],
    ]);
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
    const s = sectionsOf([opt('1', 'cfg'), opt('2', 'seed'), opt('3', 'steps')], layout);
    expect(nodeOrder(s)).toEqual(['2', '3', '1']);
  });
});
