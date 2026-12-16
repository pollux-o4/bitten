import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import type { Pt } from './box';
import { groupAt, groupOfNodes } from './mapGroups';

// WF-002
interface NodeValues {
  id: string;
  title: string;
  options: WorkflowOptionDto[];
}
export interface Section {
  key: string;
  title: string;
  color?: string | undefined;
  nodes: NodeValues[];
}

type Role = WorkflowOptionDto['role'];
// 부정 프롬프트는 드물게 고쳐 끝에 둠.
const KEY_ROLES: readonly Role[] = ['image', 'prompt', 'seed', 'negative'];
const keyRank = (o: Pick<WorkflowOptionDto, 'role'>) => {
  const i = KEY_ROLES.indexOf(o.role);
  return i < 0 ? KEY_ROLES.length : i;
};
export const keyFirst = <T extends Pick<WorkflowOptionDto, 'role'>>(options: readonly T[]): T[] =>
  [...options].sort((a, b) => keyRank(a) - keyRank(b));
const PURPOSES = [
  ['model', 'workflow.section.model'],
  ['size', 'workflow.section.size'],
  ['sampling', 'workflow.section.sampling'],
  ['etc', 'workflow.section.etc'],
] as const;
const PURPOSE_RANK = ['model', 'sampling', 'size'] as const;
const purposeOf = (n: NodeValues) => PURPOSE_RANK.find((p) => n.options.some((o) => o.role === p)) ?? 'etc';
// 적으면 한 칸이 더 빨리 읽힘.
const SPLIT_AFTER = 8;

function bucket<K, T>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = out.get(key);
    if (list) list.push(item);
    else out.set(key, [item]);
  }
  return out;
}
const reading = (a: Pt, b: Pt) => a.x - b.x || a.y - b.y;

function keySection(options: readonly WorkflowOptionDto[]): Section[] {
  if (!options.length) return [];
  const sorted = keyFirst(options);
  return [{ key: 'key', title: t('workflow.section.key'), nodes: [{ id: '', title: '', options: sorted }] }];
}

function looseSections(nodes: NodeValues[], title: string): Section[] {
  if (nodes.reduce((n, x) => n + x.options.length, 0) <= SPLIT_AFTER) return [{ key: 'g-1', title, nodes }];
  const by = bucket(nodes, purposeOf);
  return PURPOSES.flatMap(([p, label]) => {
    const own = by.get(p);
    return own ? [{ key: `p-${p}`, title: t(label), nodes: own }] : [];
  });
}

/** 칸 키 → 그 칸을 위젯 줄로 그리는 노드(위젯 from이 가리키는 칸). */
function shownAt(layout?: WorkflowLayoutDto): Map<string, string> {
  const out = new Map<string, string>();
  for (const n of layout?.nodes ?? [])
    for (const w of n.widgets ?? []) if (w.from) out.set(`${w.from}.${w.name}`, n.id);
  return out;
}

export function sectionsOf(
  options: readonly WorkflowOptionDto[],
  layout?: WorkflowLayoutDto,
  titles?: ReadonlyMap<string, string>,
): Section[] {
  const at = new Map(layout?.nodes.map((n) => [n.id, n]));
  const pos = (id: string): Pt => at.get(id) ?? { x: Number(id) || 0, y: 0 };
  const groups = layout?.groups ?? [];
  const groupIdx = layout ? groupOfNodes(layout) : new Map<string, number>();

  const isKey = (o: WorkflowOptionDto) => KEY_ROLES.includes(o.role);
  const shown = shownAt(layout);
  // 지도에 제 노드가 없는 칸(묶음 스위치 등)은 그 칸을 그리는 노드(예: 묶음 우회기)에 선다: 지도·인스펙터·커스텀이 같은 자리.
  const home = (o: WorkflowOptionDto) => (at.has(o.node) ? o.node : (shown.get(o.key) ?? o.node));
  const nodes = [
    ...bucket(
      options.filter((o) => !isKey(o)),
      home,
    ),
  ]
    .map(
      ([id, own]): NodeValues => ({
        id,
        title: titles?.get(id) ?? at.get(id)?.title ?? own[0]?.type ?? id,
        options: own,
      }),
    )
    .sort((a, b) => reading(pos(a.id), pos(b.id)));
  const byGroup = bucket(nodes, (n) => groupAt(groupIdx, n.id));
  const outside = t(groups.length ? 'workflow.section.outside' : 'workflow.section.all');

  const grouped = groups
    .map((g, i) => ({ g, i, own: byGroup.get(i) }))
    .sort((a, b) => reading(a.g, b.g))
    .flatMap(({ g, i, own }) => (own ? [{ key: `g${i}`, title: g.title || outside, color: g.color, nodes: own }] : []));
  const loose = byGroup.get(-1);
  return [...keySection(options.filter(isKey)), ...grouped, ...(loose ? looseSections(loose, outside) : [])];
}

export function fieldParts(options: readonly WorkflowOptionDto[]) {
  const thumbs: WorkflowOptionDto[] = [];
  const fields: WorkflowOptionDto[] = [];
  for (const o of options) (o.kind === 'image' ? thumbs : fields).push(o);
  return [
    { kind: 'thumbs' as const, options: thumbs },
    { kind: 'fields' as const, options: fields },
  ].filter((p) => p.options.length);
}

const SHORT = 8;
// 360px 패널에서 반 칸(150px)은 시드·고르기·스위치가 잘리거나 줄이 꺾임.
export const isWideOption = (o: WorkflowOptionDto) =>
  !(o.kind === 'number' && !o.choices?.length && String(o.value ?? '').length <= SHORT);

export function nodeOrder(sections: readonly Section[]): string[] {
  const seen = new Set<string>();
  for (const s of sections)
    for (const n of s.nodes) {
      if (n.id) seen.add(n.id);
      else for (const o of n.options) seen.add(o.node);
    }
  return [...seen];
}
