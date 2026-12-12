import type { OfficialWorkflowDto } from '@bitten/contracts';
import { locale } from '@bitten/ui';
import { type Answer, createFinder, type Finder, type Order, type Question } from './faceted';
import { isReady, isReceived, localized } from './officialTemplates';

/** WF-002 공식 템플릿의 찾기 조건과 정렬. 찾는 방법은 faceted가 알고, 여기는 템플릿의 무엇이 조건인지만 안다. */
type Item = OfficialWorkflowDto;

export const SORTS = ['best', 'popular', 'date', 'size', 'name'] as const;
export type TemplateSort = (typeof SORTS)[number];
/** 결과 종류(contracts의 kind). 화면 맨 위 분류 칩. */
export const KINDS = ['image', 'video', 'audio', '3d', 'llm'] as const;
export type TemplateKind = (typeof KINDS)[number];
/**
 * 하는 일 = 무엇으로 무엇을 하는가. 엔진 태그에는 형식(Int8)·모델 기술(LoRA)·화풍(Anime)·결과 종류(Video)가 섞여 있어
 * '하는 일'인 태그만 다섯 묶음에 적는다. 여기 없는 태그는 조건이 되지 않고 검색으로만 찾는다.
 */
export const TASKS = ['text', 'reference', 'edit', 'enhance', 'control'] as const;
export type TemplateTask = (typeof TASKS)[number];
const TASK_TAGS: Record<TemplateTask, ReadonlySet<string>> = {
  text: new Set([
    'Text to Image',
    'Text to Video',
    'Text to 3D',
    'Text to Audio',
    'Text to Music',
    'Text to Speech',
    'TTS',
    'Text Generation',
  ]),
  reference: new Set([
    'Image to Video',
    'Image to 3D',
    'FLF2V',
    'Reference to Video',
    'Character Reference',
    'Style Reference',
    'Audio to Video',
    'Voice Cloning',
  ]),
  edit: new Set([
    'Image Edit',
    'Video Edit',
    'Video to Video',
    'Video Extend',
    'Audio Editing',
    'Music Cover',
    'Inpainting',
    'Outpainting',
    'Relight',
    'Remove Background',
    'Style Transfer',
    'Virtual Try-On',
    'Character Replacement',
    'Layer Decompose',
    'Element Segmentation',
  ]),
  enhance: new Set(['Image Upscale', 'Video Upscale', 'Upscaling', 'Frame Interpolation']),
  control: new Set(['ControlNet', 'Motion Control', 'Pose Map', 'Depth', 'Layout', 'Camera', 'Lip Sync']),
};
const tasksOf = (i: Item) => TASKS.filter((t) => i.tags?.some((tag) => TASK_TAGS[t].has(tag)));

/** 조건 표. 새 조건은 여기에 한 줄을 더한다(화면 이름은 templateLabels). */
const FACETS = {
  kind: (i: Item) => (i.kind ? [i.kind] : []),
  runs: (i: Item) => [i.api ? 'api' : 'local'],
  ready: (i: Item) => (isReady(i) ? ['ready'] : []),
  tasks: tasksOf,
  families: (i: Item) => i.families ?? [],
};
export type TemplateFacet = keyof typeof FACETS;
const KEYS = Object.keys(FACETS) as TemplateFacet[];
/** 필터 시트에서 켜는 조건. 분류(kind)는 화면에 늘 보이므로 따로 세거나 지우지 않는다. */
const IN_SHEET = KEYS.filter((k) => k !== 'kind');

export type TemplateFilter = Question<TemplateFacet, TemplateSort>;
export type TemplateFinder = Finder<Item, TemplateFacet, TemplateSort>;
export type TemplateAnswer = Answer<Item, TemplateFacet>;

const noPicks = () => Object.fromEntries(KEYS.map((k) => [k, []])) as unknown as TemplateFilter['picks'];
export const noFilter = (): TemplateFilter => ({ query: '', picks: noPicks(), sort: 'best', reverse: false });

/** 시트에서 켠 조건을 하나씩. */
export const activePicks = ({ picks }: TemplateFilter) =>
  IN_SHEET.flatMap((facet) => picks[facet].map((value) => ({ facet, value })));
/** 시트에서 켠 조건만 끈다. 검색·분류·정렬은 그대로 둔다. */
export function clearPicks(f: TemplateFilter) {
  for (const k of IN_SHEET) f.picks[k] = [];
}
/** 여러 개 고르는 조건: 켜고 끈다. */
export function togglePick(f: TemplateFilter, facet: TemplateFacet, value: string) {
  const now = f.picks[facet];
  f.picks[facet] = now.includes(value) ? now.filter((v) => v !== value) : [...now, value];
}
/** 하나만 고르는 조건: 바꾸거나(값) 푼다(비움). */
export function setPick(f: TemplateFilter, facet: TemplateFacet, value: string | undefined) {
  f.picks[facet] = value ? [value] : [];
}

const rank = (i: Item) => (i.state === 'update' ? 0 : isReceived(i.state) ? 1 : isReady(i) ? 2 : 3);
const byName = new Intl.Collator(locale(), { numeric: true });
const popular = (a: Item, b: Item) => (b.usage ?? 0) - (a.usage ?? 0);
/** 기준마다 처음 고른 방향: 많이 쓰는 · 최신 · 작은 · 가나다. 값을 모르는 것(유료 API의 용량 등)은 늘 맨 뒤. */
const ORDERS: Record<TemplateSort, Order<Item>> = {
  best: { compare: (a, b) => rank(a) - rank(b) },
  popular: { compare: popular, known: (i) => i.usage !== undefined },
  date: { compare: (a, b) => (b.date ?? '').localeCompare(a.date ?? ''), known: (i) => !!i.date },
  size: { compare: (a, b) => (a.size ?? 0) - (b.size ?? 0), known: (i) => i.size !== undefined },
  name: { compare: (a, b) => byName.compare(localized(a).title, localized(b).title) },
};
/** 기준을 고른다. 방향은 기준마다 뜻이 다르므로 처음으로 돌린다. */
export function setSort(f: TemplateFilter, sort: TemplateSort) {
  f.sort = sort;
  f.reverse = false;
}

export const createTemplateFinder = (items: readonly Item[]): TemplateFinder =>
  createFinder(items, {
    facets: FACETS,
    text: (i) =>
      [i.title, i.path, i.group, i.ko?.title, i.ko?.group, ...(i.tags ?? []), ...(i.families ?? [])].join(' '),
    orders: ORDERS,
    tie: popular,
  });

/** 있는 결과 종류만, 정해진 순서로. */
export const kindsOf = ({ totals }: TemplateFinder) => KINDS.filter((k) => totals.kind.has(k));
/** 모델 계열. 전체에서 많은 순(고르는 동안 자리가 바뀌지 않는다). */
export const familiesOf = ({ totals }: TemplateFinder) =>
  [...totals.families].sort((a, b) => b[1] - a[1] || byName.compare(a[0], b[0])).map(([f]) => f);
