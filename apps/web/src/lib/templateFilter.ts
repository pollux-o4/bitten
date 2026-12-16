import type { OfficialWorkflowDto } from '@bitten/contracts';
import { locale } from '@bitten/ui';
import { type Answer, createFinder, type Finder, type Order, type Question } from './faceted';
import { isReady, isReceived, localized } from './officialTemplates';

// WF-002
type Item = OfficialWorkflowDto;

export const SORTS = ['best', 'popular', 'date', 'size', 'name'] as const;
export type TemplateSort = (typeof SORTS)[number];
export const KINDS = ['image', 'video', 'audio', '3d', 'llm'] as const;
export type TemplateKind = (typeof KINDS)[number];
// 엔진 태그 중 '하는 일'만 묶음(나머지는 검색으로만 찾음).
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

const FACETS = {
  kind: (i: Item) => (i.kind ? [i.kind] : []),
  runs: (i: Item) => [i.api ? 'api' : 'local'],
  ready: (i: Item) => (isReady(i) ? ['ready'] : []),
  tasks: tasksOf,
  families: (i: Item) => i.families ?? [],
};
export type TemplateFacet = keyof typeof FACETS;
const KEYS = Object.keys(FACETS) as TemplateFacet[];
// kind는 화면에 항상 보이므로 시트 필터에서 제외.
const IN_SHEET = KEYS.filter((k) => k !== 'kind');

export type TemplateFilter = Question<TemplateFacet, TemplateSort>;
export type TemplateFinder = Finder<Item, TemplateFacet, TemplateSort>;
export type TemplateAnswer = Answer<Item, TemplateFacet>;

const noPicks = () => Object.fromEntries(KEYS.map((k) => [k, []])) as unknown as TemplateFilter['picks'];
export const noFilter = (): TemplateFilter => ({ query: '', picks: noPicks(), sort: 'best', reverse: false });

export const activePicks = ({ picks }: TemplateFilter) =>
  IN_SHEET.flatMap((facet) => picks[facet].map((value) => ({ facet, value })));
export function clearPicks(f: TemplateFilter) {
  for (const k of IN_SHEET) f.picks[k] = [];
}
export function togglePick(f: TemplateFilter, facet: TemplateFacet, value: string) {
  const now = f.picks[facet];
  f.picks[facet] = now.includes(value) ? now.filter((v) => v !== value) : [...now, value];
}
export function setPick(f: TemplateFilter, facet: TemplateFacet, value: string | undefined) {
  f.picks[facet] = value ? [value] : [];
}

const rank = (i: Item) => (i.state === 'update' ? 0 : isReceived(i.state) ? 1 : isReady(i) ? 2 : 3);
const byName = new Intl.Collator(locale(), { numeric: true });
const popular = (a: Item, b: Item) => (b.usage ?? 0) - (a.usage ?? 0);
// 알 수 없는 값(유료 API 용량 등)은 항상 맨 뒤.
const ORDERS: Record<TemplateSort, Order<Item>> = {
  best: { compare: (a, b) => rank(a) - rank(b) },
  popular: { compare: popular, known: (i) => i.usage !== undefined },
  date: { compare: (a, b) => (b.date ?? '').localeCompare(a.date ?? ''), known: (i) => !!i.date },
  size: { compare: (a, b) => (a.size ?? 0) - (b.size ?? 0), known: (i) => i.size !== undefined },
  name: { compare: (a, b) => byName.compare(localized(a).title, localized(b).title) },
};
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

export const kindsOf = ({ totals }: TemplateFinder) => KINDS.filter((k) => totals.kind.has(k));
// 고르는 동안 자리 바뀜을 막기 위해 전체 빈도순 고정.
export const familiesOf = ({ totals }: TemplateFinder) =>
  [...totals.families].sort((a, b) => b[1] - a[1] || byName.compare(a[0], b[0])).map(([f]) => f);
