// UI-006: 격자 재배치 — 바뀌기 전 자리를 기억해 옮겨 가고, 보던 칸은 화면에서 제자리를 지킨다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const motion = vi.hoisted(() => ({ move: true, calls: [] as string[] }));
vi.mock('vue', () => ({ nextTick: (fn?: () => unknown) => Promise.resolve().then(fn) }));
vi.mock('../motion/flip', () => ({
  cancelFlip: (el: { dataset: { cell: string } }) => motion.calls.push(`cancel:${el.dataset.cell}`),
  invert: (a: { top: number }, b: { top: number }) => (a.top === b.top ? null : { x: 0, y: a.top - b.top, s: 1 }),
  motionTokens: () => ({ move: motion.move }),
  playEnter: (el: { dataset: { cell: string } }) => motion.calls.push(`enter:${el.dataset.cell}`),
  playMove: (el: { dataset: { cell: string } }) => motion.calls.push(`move:${el.dataset.cell}`),
}));

class FakeEl {
  isConnected = true;
  parentElement: FakeEl | null = null;
  constructor(
    public dataset: Record<string, string>,
    public top = 0,
  ) {}
  getBoundingClientRect() {
    return { top: this.top, left: 0, width: 10, height: 10 } as DOMRect;
  }
}

class FakeRoot {
  cells: FakeEl[] = [];
  querySelectorAll() {
    return this.cells;
  }
  querySelector(sel: string) {
    return this.cells.find((c) => sel.includes(`"${c.dataset.cell}"`)) ?? null;
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
let scrolled: number[];

beforeEach(() => {
  motion.move = true;
  motion.calls = [];
  scrolled = [];
  vi.stubGlobal('HTMLElement', FakeEl);
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('scrollBy', (o: { top: number }) => scrolled.push(o.top));
});
afterEach(() => vi.unstubAllGlobals());

async function setup(
  root: FakeRoot | undefined,
  animate = true,
  offset: (box: HTMLElement, i: number) => number | null = () => null,
) {
  const { createRelayout } = await import('./relayout');
  const measureAll = vi.fn();
  const r = createRelayout({
    root: () => root as unknown as HTMLElement,
    measureAll,
    offset,
    animate: () => animate,
  });
  return { r, measureAll };
}

describe('ui_006_relayout', () => {
  it('ui_006_옮겨간_칸은_이동_새_칸은_등장_제자리는_가만히', async () => {
    const root = new FakeRoot();
    root.cells = [new FakeEl({ cell: 'a' }, 0), new FakeEl({ cell: 'b' }, 50)];
    const { r, measureAll } = await setup(root);
    r.begin();
    r.begin(); // 진행 중 중복 호출은 무시
    root.cells = [new FakeEl({ cell: 'a' }, 0), new FakeEl({ cell: 'b' }, 120), new FakeEl({ cell: 'c' }, 200)];
    await flush();
    expect(measureAll).toHaveBeenCalledTimes(1);
    expect(motion.calls.filter((c) => !c.startsWith('cancel'))).toEqual(['move:b', 'enter:c']);
    expect(scrolled).toEqual([]); // 맨 위에서는 기준 칸을 잡지 않음
  });

  it('ui_006_움직임_끔이면_측정만_하고_뿌리_없으면_아무것도_안함', async () => {
    const off = await setup(new FakeRoot(), false);
    off.r.begin();
    await flush();
    expect(off.measureAll).toHaveBeenCalledTimes(1);
    expect(motion.calls).toEqual([]);

    const none = await setup(undefined);
    none.r.begin();
    await flush();
    expect(none.measureAll).not.toHaveBeenCalled();
  });

  it('ui_006_줄인_움직임_토큰이면_자리만_다시_잡고_재생하지_않음', async () => {
    motion.move = false;
    const root = new FakeRoot();
    root.cells = [new FakeEl({ cell: 'a' }, 0)];
    const { r, measureAll } = await setup(root);
    r.begin();
    root.cells = [new FakeEl({ cell: 'a' }, 80)];
    await flush();
    expect(measureAll).toHaveBeenCalled();
    expect(motion.calls).toEqual(['cancel:a']);
  });

  it('ui_006_스크롤_중_보던_칸이_밀리면_그만큼_스크롤해_제자리', async () => {
    vi.stubGlobal('scrollY', 300);
    const root = new FakeRoot();
    root.cells = [new FakeEl({ cell: 'off' }, -40), new FakeEl({ cell: 'seen', i: '0' }, 10)];
    const { r } = await setup(root);
    r.begin();
    root.cells = [new FakeEl({ cell: 'seen', i: '0' }, 70)];
    await flush();
    expect(scrolled).toEqual([60]);
  });

  it('ui_006_보던_칸이_사라지면_묶음_위치와_줄_위치로_추정', async () => {
    vi.stubGlobal('scrollY', 300);
    const box = new FakeEl({ k: '2' }, 0);
    const seen = new FakeEl({ cell: 'gone', i: '5' }, 10);
    seen.parentElement = box;
    const root = new FakeRoot();
    root.cells = [seen];
    const { r } = await setup(root, true, (_b, i) => (i === 5 ? 200 : null));
    r.begin();
    root.cells = [];
    box.top = 30; // 묶음 30 + 5번째 칸의 줄 위치 200
    await flush();
    expect(scrolled).toEqual([220]);

    // 묶음도 떨어져 나가면 스크롤하지 않음
    scrolled = [];
    root.cells = [seen];
    r.begin();
    root.cells = [];
    box.isConnected = false;
    await flush();
    expect(scrolled).toEqual([]);
  });
});
