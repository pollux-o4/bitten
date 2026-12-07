import type { WorkflowLayoutDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { membersOf, useLayoutDraft } from './layoutDraft';
import { snapBox } from './snap';

const node = (id: string, x: number, y: number) => ({ id, type: 'T', title: id, x, y, w: 100, h: 50, mode: 0 });
const layout = (): WorkflowLayoutDto => ({
  nodes: [node('1', 0, 0), node('2', 300, 0)],
  links: [],
  groups: [{ title: 'G', x: -20, y: -60, w: 200, h: 200 }],
});

describe('WF-003 배치 편집', () => {
  it('wf_003_가까운_선에_붙고_가이드는_두_상자를_잇는다_멀면_그대로', () => {
    const s = snapBox({ x: 203, y: 4, w: 100, h: 50 }, [{ x: 0, y: 0, w: 100, h: 50 }], 6);
    expect([s.dx, s.dy]).toEqual([0, -4]);
    expect(s.guides).toEqual([{ x1: 0, y1: 0, x2: 303, y2: 0 }]);
    const c = snapBox({ x: 44, y: 200, w: 10, h: 10 }, [{ x: 0, y: 0, w: 100, h: 50 }], 6);
    expect(c.dx).toBe(1); // 가운데끼리(49 → 50)
    expect(snapBox({ x: 500, y: 500, w: 10, h: 10 }, [{ x: 0, y: 0, w: 100, h: 50 }], 6)).toEqual({
      dx: 0,
      dy: 0,
      guides: [],
    });
  });

  it('wf_003_끌기_한번이_되돌리기_한칸_원본이_바뀌면_초안을_비운다', () => {
    const src = ref<WorkflowLayoutDto | undefined>(layout());
    const d = useLayoutDraft(src);
    expect(d.dirty.value).toBe(false);
    d.begin();
    d.move({ nodes: [['1', 10, 10]] });
    d.move({ nodes: [['1', 20, 20]], groups: [[0, 0, 0]] });
    expect(d.layout.value?.nodes[0]).toMatchObject({ x: 20, y: 20 });
    expect(d.layout.value?.groups[0]).toMatchObject({ x: 0, y: 0, w: 200 });
    expect(d.dirty.value).toBe(true);
    d.undo();
    expect(d.layout.value?.nodes[0]).toMatchObject({ x: 0, y: 0 });
    expect(d.dirty.value).toBe(false);
    d.redo();
    expect(d.placement().nodes['1']).toEqual([20, 20]);
    src.value = layout();
    return Promise.resolve().then(() => {
      expect(d.dirty.value).toBe(false);
      expect(d.canUndo.value).toBe(false);
    });
  });

  it('wf_003_묶음에_든_노드는_가운데로_판정', () => {
    expect(membersOf(layout(), { x: -20, y: -60, w: 200, h: 200 })).toEqual(['1']);
  });
});
