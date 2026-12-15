import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import type { Pt } from './box';
import { groupAt, groupOfNodes } from './mapGroups';

/**
 * WF-002 값 배치 규칙(순수 함수). 이번 실행 값을 그래프 지도와 같은 단위로 나눈다:
 * 주요 값(이미지·프롬프트·시드·부정 프롬프트) → ComfyUI 묶음 → 노드. 그래프에서 노드를 고르면 같은 노드 칸으로 간다.
 */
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
/** 자주 바꾸는 값과 그 순서. 부정 프롬프트는 드물게 고쳐 끝에 둔다. */
const KEY_ROLES: readonly Role[] = ['image', 'prompt', 'seed', 'negative'];
const keyRank = (o: Pick<WorkflowOptionDto, 'role'>) => {
  const i = KEY_ROLES.indexOf(o.role);
  return i < 0 ? KEY_ROLES.length : i;
};
/** 자주 바꾸는 칸 먼저(안정 정렬, 나머지는 원래 순서). 접힌 목록에서도 핵심 칸이 앞 4개에 보인다. O(n log n). */
export const keyFirst = <T extends Pick<WorkflowOptionDto, 'role'>>(options: readonly T[]): T[] =>
  [...options].sort((a, b) => keyRank(a) - keyRank(b));
/** 묶음 밖 노드를 나누는 용도. 앞쪽이 화면 순서. */
const PURPOSES = [
  ['model', 'workflow.section.model'],
  ['size', 'workflow.section.size'],
  ['sampling', 'workflow.section.sampling'],
  ['etc', 'workflow.section.etc'],
] as const;
/** 한 노드에 여러 역할이 섞였을 때 노드를 대표하는 순서. */
const PURPOSE_RANK = ['model', 'sampling', 'size'] as const;
const purposeOf = (n: NodeValues) => PURPOSE_RANK.find((p) => n.options.some((o) => o.role === p)) ?? 'etc';
/** 묶음 밖 값이 이보다 많으면 용도별로 나눈다(적으면 한 칸이 더 빨리 읽힌다). */
const SPLIT_AFTER = 8;

/** 같은 열쇠끼리 순서대로 묶는다. O(n). */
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
/** 그래프 읽는 순서: 왼→오, 위→아래. */
const reading = (a: Pt, b: Pt) => a.x - b.x || a.y - b.y;

function keySection(options: readonly WorkflowOptionDto[]): Section[] {
  if (!options.length) return [];
  const sorted = keyFirst(options);
  return [{ key: 'key', title: t('workflow.section.key'), nodes: [{ id: '', title: '', options: sorted }] }];
}

/** 묶음 밖 노드: 적으면 한 칸, 많으면 용도별. */
function looseSections(nodes: NodeValues[], title: string): Section[] {
  if (nodes.reduce((n, x) => n + x.options.length, 0) <= SPLIT_AFTER) return [{ key: 'g-1', title, nodes }];
  const by = bucket(nodes, purposeOf);
  return PURPOSES.flatMap(([p, label]) => {
    const own = by.get(p);
    return own ? [{ key: `p-${p}`, title: t(label), nodes: own }] : [];
  });
}

/**
 * 주요 값 → 묶음(그래프 읽는 순서, 노드도 같은 순서) → 묶음 밖. 배치가 없으면(API 형식) 노드 번호순.
 * titles: 노드 id → 보일 이름(서브그래프 안쪽 포함). 없으면 배치 제목 → 노드 type. O(n log n + n·g).
 */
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
  const nodes = [
    ...bucket(
      options.filter((o) => !isKey(o)),
      (o) => o.node,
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

/** 이미지는 썸네일 줄(thumbs), 나머지는 칸 격자(fields). 빈 쪽은 빠진다. O(n). */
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
/**
 * 한 줄을 다 쓰는 값. 둘씩 나란히 서는 것은 짧은 숫자(단계·CFG 등, 8자 이하)뿐:
 * 좁은 패널(360px)에서 반 칸은 150px라, 긴 숫자(시드)·고르기(이름+개수 배지)·스위치 이름은 잘리거나 줄이 꺾인다. O(1).
 */
export const isWideOption = (o: WorkflowOptionDto) =>
  !(o.kind === 'number' && !o.choices?.length && String(o.value ?? '').length <= SHORT);

/** 지도·값 칸·시트가 함께 쓰는 노드 순서: 주요 값의 노드 → 묶음 순서. 중복 없음. O(n). */
export function nodeOrder(sections: readonly Section[]): string[] {
  const seen = new Set<string>();
  for (const s of sections)
    for (const n of s.nodes) {
      if (n.id) seen.add(n.id);
      else for (const o of n.options) seen.add(o.node);
    }
  return [...seen];
}
