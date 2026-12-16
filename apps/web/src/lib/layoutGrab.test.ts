import type { WorkflowLayoutDto } from '@bitten/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { Move } from './layoutDraft';
import { resized, useLayoutGrab } from './layoutGrab';

// 가짜 DOM: closest(selector)가 data-* 속성을 돌려주는 최소 요소.
const el = (data: Record<string, string>) =>
  ({
    closest: (sel: string) => {
      const key = sel.slice(6, -1); // [data-x] → x
      return key in data ? { dataset: { [key]: data[key] } } : null;
    },
  }) as unknown as Element;
const ev = (o: Partial<PointerEvent> = {}) => ({ shiftKey: false, altKey: false, ...o }) as PointerEvent;

function setup() {
  const layout = ref({
    nodes: [
      { id: 'a', x: 0, y: 100, w: 200, h: 100 },
      { id: 'b', x: 500, y: 103, w: 200, h: 100 },
      { id: 'c', x: 1000, y: 1000, w: 200, h: 100 },
    ],
    groups: [{ x: 900, y: 900, w: 400, h: 300, title: 'g' }],
  } as unknown as WorkflowLayoutDto);
  const moves: Move[] = [];
  const on = { start: vi.fn(), move: (m: Move) => moves.push(m) };
  return { ...useLayoutGrab(layout, () => 1, on), on, moves };
}

describe('WF-003 배치 끌기', () => {
  it('wf_003_크기_조절은_최소_크기_아래로_줄지_않는다', () => {
    expect(resized([300, 200], 10.4, -5)).toEqual([310, 195]);
    expect(resized([300, 200], -1000, -1000)).toEqual([120, 40]);
  });

  it('wf_003_끌기_한_번은_start를_한_번만_부른다', () => {
    const s = setup();
    const g = s.grab(el({ node: 'c' }), { x: 0, y: 0 });
    g?.move({ x: 50, y: 0 }, ev({ altKey: true }));
    g?.move({ x: 60, y: 0 }, ev({ altKey: true }));
    expect(s.on.start).toHaveBeenCalledTimes(1);
    expect(s.moves.at(-1)).toEqual({ nodes: [['c', 1060, 1000]] });
  });

  it('wf_003_가까운_노드에_붙고_alt면_스냅이_꺼진다', () => {
    const s = setup();
    const g = s.grab(el({ node: 'a' }), { x: 0, y: 0 });
    g?.move({ x: 0, y: 1 }, ev()); // b의 위쪽 선(y 103)까지 2px 붙는다
    expect(s.moves.at(-1)).toEqual({ nodes: [['a', 0, 103]] });
    expect(s.guides.value.length).toBeGreaterThan(0);
    g?.move({ x: 0, y: 1 }, ev({ altKey: true }));
    expect(s.moves.at(-1)).toEqual({ nodes: [['a', 0, 101]] });
    expect(s.guides.value).toEqual([]);
    g?.end();
    expect(s.guides.value).toEqual([]);
  });

  it('wf_003_shift는_큰_쪽_축으로_고정한다', () => {
    const s = setup();
    const g = s.grab(el({ node: 'c' }), { x: 0, y: 0 });
    g?.move({ x: 40, y: 15 }, ev({ shiftKey: true, altKey: true }));
    expect(s.moves.at(-1)).toEqual({ nodes: [['c', 1040, 1000]] });
    g?.move({ x: 10, y: -30 }, ev({ shiftKey: true, altKey: true }));
    expect(s.moves.at(-1)).toEqual({ nodes: [['c', 1000, 970]] });
  });

  it('wf_003_그룹을_끌면_안쪽_노드와_그룹이_함께_움직인다', () => {
    const s = setup();
    const g = s.grab(el({ group: '0' }), { x: 0, y: 0 });
    g?.move({ x: 7, y: 9 }, ev({ altKey: true }));
    expect(s.moves.at(-1)).toEqual({ nodes: [['c', 1007, 1009]], groups: [[0, 907, 909]] });
  });

  it('wf_003_손잡이는_크기를_바꾸고_없는_대상은_무시한다', () => {
    const s = setup();
    s.grab(el({ resize: 'a' }), { x: 0, y: 0 })?.move({ x: 20, y: 30 }, ev());
    expect(s.moves.at(-1)).toEqual({ sizes: [['a', 220, 130]] });
    expect(s.grab(el({ resize: 'zz' }), { x: 0, y: 0 })).toBeUndefined();
    expect(s.grab(el({ node: 'zz' }), { x: 0, y: 0 })).toBeUndefined();
    expect(s.grab(el({ group: '9' }), { x: 0, y: 0 })).toBeUndefined();
    expect(s.grab(el({}), { x: 0, y: 0 })).toBeUndefined();
  });
});
