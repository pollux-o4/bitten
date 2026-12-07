import type { WorkflowDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { foldersOf, groupByFolder, since, widgetsByNode } from './workflowLibrary';

const wf = (path: string) =>
  ({ id: `amd:${path}`, path, name: path, engine: 'amd', modified: 0 }) as unknown as WorkflowDto;

describe('workflowLibrary', () => {
  const list = [wf('b/x.json'), wf('top.json'), wf('a/y.json'), wf('b/z.json')];
  it('wf_002_폴더별로_묶고_이름순', () => {
    expect(groupByFolder(list).map(([d, l]) => [d, l.length])).toEqual([
      ['', 1],
      ['a', 1],
      ['b', 2],
    ]);
  });
  it('wf_002_찾기는_경로_전체에', () => {
    expect(groupByFolder(list, ' B/ ').map(([d]) => d)).toEqual(['b']);
    expect(foldersOf(list)).toEqual(['a', 'b']);
  });
  it('wf_002_수정_시각', () => {
    const now = Date.UTC(2026, 0, 31);
    expect(since(0, now)).toBe('');
    expect(since(now - 1000, now)).toBe('오늘');
    expect(since(now - 3 * 86_400_000, now)).toContain('3');
  });
  it('wf_002_노드별_위젯_줄은_바뀐_값을_쓴다', () => {
    const m = widgetsByNode(
      [
        { key: '1.a', node: '1', input: 'a', value: 1 },
        { key: '1.b', node: '1', input: 'b', value: 2 },
      ],
      { '1.b': 9 },
    );
    expect(m.get('1')).toEqual([
      { input: 'a', value: 1 },
      { input: 'b', value: 9 },
    ]);
  });
});
