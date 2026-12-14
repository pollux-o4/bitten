// CUS-001 편집 시트 목록(순수 함수). 줄 = 칸 묶음 하나(groupsOf), 묶음 = 홈에 보이는 칸 → WF-002 값 배치(sectionsOf).
// 워크플로마다 다른 규칙은 두지 않는다: 순서·묶음·찾기 모두 옵션의 역할·키·이름만 본다.
import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { groupPreview, groupsOf, type OptionGroup } from './option-groups';
import { homeLabels, inputName } from './options';
import { keyFirst, sectionsOf } from './workflowSections';

export interface SheetRow {
  /** 묶음 id(객체 밖 칸이면 칸 키). */
  readonly id: string;
  readonly group: OptionGroup<WorkflowOptionDto>;
  readonly title: string;
  /** 노드 종류 — 같은 이름 칸을 구분한다. */
  readonly type: string;
  /** 찾기 대상(소문자): 이름·입력·종류·키. 값은 화면이 지금 값으로 더한다. */
  readonly haystack: string;
}
export interface SheetSection {
  readonly key: string;
  readonly title: string;
  readonly color?: string | undefined;
  readonly rows: readonly SheetRow[];
}

const OPEN = 'open';

function rowOf(g: OptionGroup<WorkflowOptionDto>, labels: Readonly<Record<string, string>>): SheetRow {
  const first = g.members[0] as WorkflowOptionDto;
  const title =
    first.key === g.id
      ? (labels[first.key] ?? first.key)
      : inputName((first.input ?? '').split(' ').slice(0, 2).join(' '), first.label);
  const haystack = [title, first.type, first.label, ...g.members.map((o) => `${o.input} ${o.key}`)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return { id: g.id, group: g, title, type: first.type, haystack };
}

/**
 * 편집 목록: 저장된 노출이 든 줄은 맨 위 「홈에 보이는 칸」, 나머지는 sectionsOf 묶음 순서 그대로.
 * 기준이 저장본이라 시트에서 범위를 바꿔도 줄이 옮겨 다니지 않는다. 시간 O(n log n), 공간 O(n).
 */
export function sheetSections(
  options: readonly WorkflowOptionDto[],
  exposed: readonly string[],
  layout?: WorkflowLayoutDto,
  titles?: ReadonlyMap<string, string>,
): SheetSection[] {
  const open = new Set(exposed);
  const labels = homeLabels(options);
  const home = new Map<string, { title: string; color?: string | undefined; index: number }>();
  const sections = sectionsOf(options, layout, titles);
  sections.forEach((s, index) => {
    for (const n of s.nodes) for (const o of n.options) home.set(o.key, { title: s.title, color: s.color, index });
  });
  const out = new Map<string, { title: string; color?: string | undefined; index: number; rows: SheetRow[] }>();
  for (const g of groupsOf(keyFirst(options))) {
    const isOpen = g.members.some((o) => open.has(o.key));
    const at = home.get(g.members[0]?.key ?? '');
    const key = isOpen ? OPEN : String(at?.index ?? 'etc');
    const bucket = out.get(key) ?? {
      title: isOpen ? t('custom.setup.open') : (at?.title ?? ''),
      color: isOpen ? undefined : at?.color,
      index: isOpen ? -1 : (at?.index ?? Number.MAX_SAFE_INTEGER),
      rows: [],
    };
    bucket.rows.push(rowOf(g, labels));
    out.set(key, bucket);
  }
  return [...out]
    .sort(([, a], [, b]) => a.index - b.index)
    .map(([k, b]) => ({
      key: k === OPEN ? OPEN : (sections[Number(k)]?.key ?? k),
      title: b.title,
      color: b.color,
      rows: b.rows,
    }));
}

/** 줄의 지금 값 한 줄(객체 안 묶음은 글 칸, 아니면 값). 편집본 값이 있으면 그것. */
export function rowPreview(row: SheetRow, values: Readonly<Record<string, unknown>> = {}): string {
  const members = row.group.members.map((o) => (o.key in values ? { ...o, value: values[o.key] } : o));
  if (members.length > 1 || members[0]?.key !== row.id) return groupPreview({ id: row.id, members }) ?? '';
  const v = members[0]?.value;
  return v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim();
}

/** 찾기: 띄어 쓴 낱말이 모두 이름·종류·키·지금 값 어딘가에 있으면 남긴다. 빈 묶음은 뺀다. O(n·q). */
export function filterSections(
  sections: readonly SheetSection[],
  query: string,
  values: Readonly<Record<string, unknown>> = {},
): SheetSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...sections];
  const hit = (r: SheetRow) => {
    const text = `${r.haystack} ${rowPreview(r, values).toLowerCase()}`;
    return words.every((w) => text.includes(w));
  };
  return sections.map((s) => ({ ...s, rows: s.rows.filter(hit) })).filter((s) => s.rows.length);
}
