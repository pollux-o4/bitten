import type { OfficialWorkflowDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import {
  activePicks,
  clearPicks,
  createTemplateFinder,
  familiesOf,
  KINDS,
  kindsOf,
  noFilter,
  SORTS,
  setSort,
  TASKS,
  type TemplateFilter,
} from './templateFilter';

const tpl = (title: string, extra: Partial<OfficialWorkflowDto> = {}): OfficialWorkflowDto => ({
  path: `${title}.json`,
  title,
  state: 'new',
  models: [{ name: 'm' }],
  ...extra,
});
const ITEMS = [
  tpl('B', { tags: ['Image Edit'], families: ['FLUX'], usage: 1, date: '2026-01-01', size: 30 }),
  tpl('A', { tags: ['Image Edit', 'API', 'Int8'], families: ['Nano'], usage: 9, date: '2025-01-01', api: true }),
  tpl('C', { tags: ['Text to Video', 'Video'], families: ['Wan', 'FLUX'], usage: 5, date: '2026-05-01', size: 10 }),
];
const finder = createTemplateFinder(ITEMS);
type Ask = Partial<TemplateFilter['picks'] & Pick<TemplateFilter, 'query' | 'sort' | 'reverse'>>;
const question = ({ query = '', sort = 'best', reverse = false, ...picks }: Ask): TemplateFilter => ({
  query,
  sort,
  reverse,
  picks: { ...noFilter().picks, ...picks },
});
const titles = (a: Ask) => finder.ask(question(a)).hits.map((i) => i.title);

describe('wf_002_template_filter', () => {
  it('wf_002_filter_or_within_and_across: 같은 조건은 OR, 조건끼리는 AND', () => {
    expect(titles({ tasks: ['edit', 'text'] })).toEqual(['A', 'C', 'B']);
    expect(titles({ tasks: ['edit', 'text'], families: ['FLUX'] })).toEqual(['C', 'B']);
  });
  it('wf_002_filter_runs: 내 컴퓨터와 유료 API는 서로 나뉜다', () => {
    expect(titles({ runs: ['api'] })).toEqual(['A']);
    expect(titles({ runs: ['local'] })).toEqual(['C', 'B']);
  });
  it('wf_002_sort: 인기·최신·용량(모르면 맨 뒤)·이름', () => {
    expect(titles({ sort: 'popular' })).toEqual(['A', 'C', 'B']);
    expect(titles({ sort: 'date' })).toEqual(['C', 'B', 'A']);
    expect(titles({ sort: 'size' })).toEqual(['C', 'B', 'A']);
    expect(titles({ sort: 'name' })).toEqual(['A', 'B', 'C']);
  });
  it('wf_002_sort_direction: 방향을 뒤집어도 값을 모르는 것은 맨 뒤, 기준을 바꾸면 처음 방향', () => {
    expect(titles({ sort: 'size', reverse: true })).toEqual(['B', 'C', 'A']);
    expect(titles({ sort: 'date', reverse: true })).toEqual(['A', 'B', 'C']);
    expect(titles({ sort: 'name', reverse: true })).toEqual(['C', 'B', 'A']);
    const f = question({ sort: 'size', reverse: true });
    setSort(f, 'name');
    expect([f.sort, f.reverse]).toEqual(['name', false]);
  });
  it('wf_002_tasks_only_tasks: 형식(Int8)·결과 종류(Video) 태그는 작업이 아니라 검색으로만 찾는다', () => {
    const counts = finder.ask(noFilter()).counts.tasks;
    expect([...counts.keys()].sort()).toEqual(['edit', 'text']);
    expect(titles({ query: 'int8' })).toEqual(['A']);
  });
  it('wf_002_choice_limit: 분류·작업·정렬의 선택지는 작업 기억 한계(5개)를 넘지 않는다', () => {
    for (const list of [KINDS, TASKS, SORTS]) expect(list.length).toBeLessThanOrEqual(5);
  });
  it('wf_002_kinds_and_families: 종류는 정해진 순서로 있는 것만, 모델은 많은 순', () => {
    const kinds = [tpl('x', { kind: 'video' }), tpl('y', { kind: 'image' }), tpl('z', { kind: 'video' })];
    expect(kindsOf(createTemplateFinder(kinds))).toEqual(['image', 'video']);
    expect(familiesOf(finder)).toEqual(['FLUX', 'Nano', 'Wan']);
  });
  it('wf_002_facet_counts: 자기 조건은 빼고 나머지만 적용한 개수', () => {
    const { counts } = finder.ask(question({ tasks: ['edit'], runs: ['local'] }));
    expect(Object.fromEntries(counts.tasks)).toEqual({ edit: 1, text: 1 });
    expect(Object.fromEntries(counts.runs)).toEqual({ local: 1, api: 1 });
    expect(Object.fromEntries(counts.families)).toEqual({ FLUX: 1 });
  });
  it('wf_002_filter_clear: 시트 조건만 끄고 검색·분류·정렬은 남긴다', () => {
    const f = question({ query: 'q', sort: 'name', kind: ['image'], tasks: ['edit'], runs: ['api'], ready: ['ready'] });
    expect(activePicks(f)).toHaveLength(3);
    clearPicks(f);
    expect(f).toEqual(question({ query: 'q', sort: 'name', kind: ['image'] }));
  });
});
