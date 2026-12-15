import type { WorkflowDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { engineTags, foldersOf, groupByFolder, mapRows, since } from './workflowLibrary';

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
  it('wf_002_지도_위젯_줄은_파일_값이고_바꿀수있는_값만_이번_값으로', () => {
    const node = (id: string, widgets?: { name: string; value: unknown }[]) => ({
      id,
      type: 'T',
      title: 'T',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      mode: 0,
      ...(widgets ? { widgets } : {}),
    });
    const layout = {
      nodes: [
        node('1', [
          { name: 'a', value: 1 },
          { name: 'b', value: 2 },
          { name: '', value: 'x' },
        ]),
        node('2'),
      ],
      links: [],
      groups: [],
    };
    const m = mapRows(layout, [{ key: '1.b' }], { '1.b': 9, '1.a': 5 });
    expect(m.get('1')).toEqual([
      { name: 'a', value: 1, editable: false },
      { name: 'b', value: 9, editable: true, key: '1.b' },
      { name: '', value: 'x', editable: false },
    ]);
    expect(m.has('2')).toBe(false);
  });
});

describe('wf_002 서브그래프 상자의 바깥 값', () => {
  const box = {
    id: '57',
    type: 'sub-uuid',
    title: 'Text to Image',
    x: 0,
    y: 0,
    w: 400,
    h: 200,
    mode: 0,
    widgets: [
      { name: 'text', value: 'a cat', from: '57:27' },
      { name: 'seed', value: 0, from: '57:3' },
      { name: 'switch', value: true, from: '57:32', label: 'SLG' },
      { name: 'hidden', value: 1, from: '57:9' },
    ],
  };
  it('wf_002_subgraph_promoted: 상자 본문 줄은 끌어올린 값의 실행 값을, 붙인 이름이 있으면 그 이름으로 보인다', () => {
    const options = [{ key: '57:27.text' }, { key: '57:3.seed' }];
    const rows = mapRows({ nodes: [box], links: [], groups: [] }, options, { '57:3.seed': 42 }).get('57');
    expect(rows?.[1]).toEqual({ name: 'seed', value: 42, editable: true, key: '57:3.seed' });
    expect(rows?.[2]?.name).toBe('SLG');
  });
});

describe('wf_002 엔진 꼬리표', () => {
  const wf = (engine: string) => ({ engine }) as WorkflowDto;

  it('wf_002_tags_use_engine_label_and_fall_back_to_id', () => {
    const tag = engineTags([wf('amd'), wf('eng-1')], { 'eng-1': '원격 4090' });
    expect(tag('eng-1')).toBe('원격 4090');
    expect(tag('amd')).toBe('amd');
  });

  it('wf_002_no_tag_with_single_engine', () => {
    expect(engineTags([wf('amd')], { amd: 'AMD' })('amd')).toBe('');
  });
});
