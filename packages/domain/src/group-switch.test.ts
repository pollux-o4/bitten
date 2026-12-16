import { describe, expect, it } from 'vitest';
import { bypassNodes, groupSwitches, splitGroupValues, withGroupModes } from './group-switch.ts';

const node = (id: number, x: number, mode = 0) => ({ id, pos: [x, 10], size: [100, 50], mode });
const wf = {
  nodes: [node(1, 0), node(2, 300), node(3, 300, 4), node(9, 900)],
  groups: [
    { title: 'img1', bounding: [-10, 0, 200, 100] },
    { title: 'broken' },
    { title: 'img2', bounding: [290, 0, 200, 100] },
    { title: 'empty', bounding: [5000, 0, 10, 10] },
  ],
};
const modes = (raw: unknown) => (raw as typeof wf).nodes.map((n) => n.mode);

describe('WF-002 묶음 켜기', () => {
  it('wf_002_group_switches: 노드가 든 온전한 묶음마다 스위치 칸, 순번은 지도 묶음 순번', () => {
    expect(groupSwitches(wf).map((o) => [o.key, o.label, o.value, o.controls])).toEqual([
      ['group:0.on', 'img1', true, ['1']],
      ['group:1.on', 'img2', true, ['2', '3']],
    ]);
  });

  it('wf_002_group_on_restores: 켜면 건너뛴 노드를 켠다, 꺼 둔(mute) 노드는 그대로', () => {
    const muted = { ...wf, nodes: [...wf.nodes, node(5, 310, 2)] };
    expect(modes(withGroupModes(muted, { 'group:1.on': true }))).toEqual([0, 0, 0, 0, 2]);
  });

  it('wf_002_group_subgraph: 서브그래프 정의의 묶음도 칸, 끄면 정의 안 노드를 건너뛰기', () => {
    const sub = { id: 'S', nodes: [node(7, 0)], groups: [{ title: 'Models', bounding: [-10, 0, 200, 100] }] };
    const withSub = { ...wf, nodes: [...wf.nodes, { ...node(10, 900), type: 'S' }], definitions: { subgraphs: [sub] } };
    expect(groupSwitches(withSub).at(-1)).toMatchObject({ key: 'group:S/0.on', label: 'Models', controls: ['10:7'] });
    const out = withGroupModes(withSub, { 'group:S/0.on': false }) as typeof withSub;
    expect(out.definitions.subgraphs[0]?.nodes[0]?.mode).toBe(4);
    expect(modes(out)).toEqual([...modes(wf), 0]);
  });

  it('wf_002_group_split: 묶음 스위치 값은 실행 값에서 빠진다', () => {
    expect(splitGroupValues({ 'group:0.on': false, '7.text': 'a' })).toEqual({
      groups: { 'group:0.on': false },
      rest: { '7.text': 'a' },
    });
  });

  it('wf_002_skip_empty_image: 지정한 최상위 노드를 건너뛰기', () => {
    expect(modes(bypassNodes(wf, ['9']))).toEqual([0, 0, 4, 4]);
  });
});
