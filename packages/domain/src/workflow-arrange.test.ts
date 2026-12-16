import { describe, expect, it } from 'vitest';
import { applyPlacement, arrange, layered, NODE_TITLE_H } from './workflow-arrange.ts';
import type { WorkflowLayout } from './workflow-layout.ts';

const node = (id: string, x: number, y: number, w = 100, h = 50) => ({ id, type: 'T', title: id, x, y, w, h, mode: 0 });
const link = (from: string, to: string) => ({ from, to, type: '*' });

describe('WF-003 자동 정리', () => {
  it('wf_003_연결방향으로_층_같은층은_원래_위아래_순환도_빠짐없이', () => {
    const r = layered(
      [
        { id: 'a', w: 100, h: 50, y: 0 },
        { id: 'b', w: 100, h: 50, y: 100 },
        { id: 'c', w: 100, h: 50, y: 0 },
        { id: 'x', w: 100, h: 50, y: 0 },
        { id: 'y', w: 100, h: 50, y: 0 },
      ],
      [
        ['a', 'c'],
        ['b', 'c'],
        ['x', 'y'],
        ['y', 'x'],
      ],
    );
    expect(r.at.get('a')?.x).toBe(0);
    expect(r.at.get('c')?.x).toBeGreaterThan(0);
    expect(r.at.get('a')?.y).toBeLessThan(r.at.get('b')?.y ?? 0);
    expect(r.at.size).toBe(5);
  });

  it('wf_003_묶음은_든_노드를_감싸고_겹치지_않으며_왼쪽위는_제자리', () => {
    const layout: WorkflowLayout = {
      nodes: [node('1', 500, 400), node('2', 40, 60), node('3', 900, 900), node('4', 60, 300)],
      links: [link('2', '4'), link('4', '1'), link('1', '3')],
      groups: [{ title: 'G', x: 0, y: 0, w: 400, h: 500 }],
    };
    const p = arrange(layout);
    const [gx, gy, gw, gh] = p.groups[0] ?? [0, 0, 0, 0];
    expect([gx, gy]).toEqual([0, 0]);
    for (const id of ['2', '4']) {
      const [x, y] = p.nodes[id] ?? [0, 0];
      expect(x >= gx && x + 100 <= gx + gw && y - NODE_TITLE_H >= gy && y + 50 <= gy + gh).toBe(true);
    }
    // 2 → 4는 묶음 안에서 왼쪽 → 오른쪽, 묶음 밖 1·3은 묶음 오른쪽.
    expect((p.nodes['2'] ?? [0])[0]).toBeLessThan((p.nodes['4'] ?? [0])[0]);
    expect((p.nodes['1'] ?? [0])[0]).toBeGreaterThanOrEqual(gx + gw);
    expect((p.nodes['3'] ?? [0])[0]).toBeGreaterThan((p.nodes['1'] ?? [0])[0]);
  });

  it('wf_003_배치만_덮어쓰고_나머지_값과_원본은_그대로', () => {
    const raw = {
      nodes: [
        { id: 1, pos: { 0: 1, 1: 2 }, widgets_values: [7] },
        { id: 2, pos: [0, 0] },
      ],
      links: [[1, 1, 0, 2, 0, 'IMAGE']],
      groups: [{ title: 'bad' }, { title: 'G', bounding: [0, 0, 10, 10], color: '#fff' }],
      extra: { ds: 1 },
    };
    const before = JSON.stringify(raw);
    const out = applyPlacement(raw, { nodes: { '1': [5, 6] }, groups: [[1, 2, 3, 4]] }) as typeof raw;
    expect(JSON.stringify(raw)).toBe(before);
    expect(out.nodes[0]).toEqual({ id: 1, pos: [5, 6], widgets_values: [7] });
    expect(out.nodes[1]).toEqual({ id: 2, pos: [0, 0] });
    expect(out.groups).toEqual([{ title: 'bad' }, { title: 'G', bounding: [1, 2, 3, 4], color: '#fff' }]);
    expect(out.links).toBe(raw.links);
    expect(out.extra).toBe(raw.extra);
  });

  it('wf_003_빈_워크플로와_빈_묶음은_크기를_지킨다', () => {
    expect(arrange({ nodes: [], links: [], groups: [] })).toEqual({ nodes: {}, groups: [] });
    const p = arrange({
      nodes: [node('1', 900, 900)],
      links: [],
      groups: [{ title: 'E', x: 0, y: 0, w: 300, h: 200 }],
    });
    expect(p.groups[0]?.slice(2)).toEqual([300, 200]);
    const [gx, gy] = p.groups[0] ?? [0, 0];
    const [x, y] = p.nodes['1'] ?? [0, 0];
    expect(x >= gx + 300 || y - NODE_TITLE_H >= gy + 200).toBe(true); // 묶음과 겹치지 않음
  });

  it('wf_003_겹친_묶음에서는_더_작은_안쪽_묶음에_속한다', () => {
    const p = arrange({
      nodes: [node('in', 120, 120), node('out', 20, 400)],
      links: [link('ghost', 'in'), link('in', 'in')],
      groups: [
        { title: 'Big', x: 0, y: 0, w: 600, h: 600 },
        { title: 'Small', x: 100, y: 100, w: 200, h: 200 },
      ],
    });
    const [sx, sy, sw, sh] = p.groups[1] ?? [0, 0, 0, 0];
    const [x, y] = p.nodes.in ?? [0, 0];
    expect(x >= sx && x + 100 <= sx + sw && y - NODE_TITLE_H >= sy && y + 50 <= sy + sh).toBe(true);
  });

  it('wf_003_상자_안_노드_크기_묶음은_정의별로_적용하고_모르는_경로는_무시', () => {
    const raw = {
      nodes: [{ id: 7, type: 'sub' }, { id: 8, type: 'Plain' }, 'junk'],
      groups: [{ title: 'G', bounding: [0, 0, 1, 1] }],
      definitions: {
        subgraphs: [
          { id: 'sub', nodes: [{ id: 1 }, { id: 2 }], groups: [{ title: 'S', bounding: [0, 0, 1, 1] }] },
          { id: 'other', nodes: [{ id: 1 }] },
        ],
      },
    };
    const out = applyPlacement(raw, {
      nodes: { '8': [1, 1], '7:1': [5, 5], '8:1': [9, 9], '99:1': [9, 9] },
      sizes: { '7:2': [30, 40] },
      groups: [],
      subgroups: { '7': [[2, 2, 3, 3]], '8': [[9, 9, 9, 9]] },
    }) as {
      nodes: unknown[];
      groups: unknown[];
      definitions: { subgraphs: { nodes: unknown[]; groups?: unknown[] }[] };
    };
    expect(out.nodes).toEqual([{ id: 7, type: 'sub' }, { id: 8, type: 'Plain', pos: [1, 1] }, 'junk']);
    expect(out.groups).toEqual(raw.groups); // 묶음 칸이 모자라면 원래 값
    const [sub, other] = out.definitions.subgraphs;
    expect(sub?.nodes).toEqual([
      { id: 1, pos: [5, 5] },
      { id: 2, size: [30, 40] },
    ]);
    expect(sub?.groups).toEqual([{ title: 'S', bounding: [2, 2, 3, 3] }]);
    expect(other).toBe(raw.definitions.subgraphs[1]);
  });

  it('wf_003_노드_목록이_없는_값은_그대로_돌려준다', () => {
    for (const raw of [null, 'x', { nodes: {} }]) expect(applyPlacement(raw, { nodes: {}, groups: [] })).toBe(raw);
  });
});
