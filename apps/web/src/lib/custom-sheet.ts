// CUS-001
import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { type CustomDraft, REACHES, type Reach } from './custom-draft';
import { groupPreview, groupReach, groupsOf, type OptionGroup } from './option-groups';
import { currentOf, homeLabels, inputName, isGroupSwitch } from './options';
import { keyFirst, sectionsOf } from './workflowSections';

export interface SheetRow {
  readonly id: string;
  readonly group: OptionGroup<WorkflowOptionDto>;
  readonly title: string;
  readonly type: string;
  readonly haystack: string;
}
export interface SheetSection {
  readonly key: string;
  readonly title: string;
  readonly rows: readonly SheetRow[];
}

const OPEN = 'open';
const SWITCHES = 'switches';
const isSwitchRow = (g: OptionGroup<WorkflowOptionDto>) => g.members.every(isGroupSwitch);

function rowOf(g: OptionGroup<WorkflowOptionDto>, labels: Readonly<Record<string, string>>, place = ''): SheetRow {
  const first = g.members[0] as WorkflowOptionDto;
  const title =
    first.key === g.id
      ? (labels[first.key] ?? first.key)
      : inputName((first.input ?? '').split(' ').slice(0, 2).join(' '), first.label);
  // 찾기는 칸을 품은 노드·묶음 이름으로도(지도에서 보이는 이름으로 찾는다).
  const haystack = [title, place, first.type, first.label, ...g.members.map((o) => `${o.input} ${o.key}`)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return { id: g.id, group: g, title, type: first.type, haystack };
}

// 저장된 exposed 기준이므로 시트에서 범위를 바꿔도 줄 위치가 바뀌지 않음.
export function sheetSections(
  options: readonly WorkflowOptionDto[],
  exposed: readonly string[],
  layout?: WorkflowLayoutDto,
  titles?: ReadonlyMap<string, string>,
): SheetSection[] {
  const open = new Set(exposed);
  const labels = homeLabels(options);
  const home = new Map<string, { title: string; index: number; node: string }>();
  const sections = sectionsOf(options, layout, titles);
  sections.forEach((s, index) => {
    for (const n of s.nodes) for (const o of n.options) home.set(o.key, { title: s.title, index, node: n.title });
  });
  const out = new Map<string, { title: string; index: number; rows: SheetRow[] }>();
  for (const g of groupsOf(keyFirst(options))) {
    const isOpen = g.members.some((o) => open.has(o.key));
    const at = home.get(g.members[0]?.key ?? '');
    // 묶음 켜기는 노드 이름을 몰라도 찾게 제 구역에 모은다(주요 값 다음).
    const switches = !isOpen && isSwitchRow(g);
    const key = isOpen ? OPEN : switches ? SWITCHES : String(at?.index ?? 'etc');
    const bucket = out.get(key) ?? {
      title: isOpen ? t('custom.setup.open') : switches ? t('custom.setup.switches') : (at?.title ?? ''),
      index: isOpen ? -1 : switches ? 0.5 : (at?.index ?? Number.MAX_SAFE_INTEGER),
      rows: [],
    };
    bucket.rows.push(rowOf(g, labels, `${at?.node ?? ''} ${at?.title ?? ''}`));
    out.set(key, bucket);
  }
  const sorted = [...out].sort(([, a], [, b]) => a.index - b.index);
  // 이미지 칸이 여럿이면 노드 이름(LoadImage #36) 대신 순번으로: 읽는 사람은 노드 번호를 모름.
  const images = sorted.flatMap(([, b]) => b.rows).filter(isImageRow);
  if (images.length > 1) {
    let n = 0;
    for (const [, b] of sorted)
      b.rows = b.rows.map((r) => (isImageRow(r) ? { ...r, title: t('custom.setup.image', { n: ++n }) } : r));
  }
  return sorted.map(([k, b]) => ({
    key: k === OPEN ? OPEN : (sections[Number(k)]?.key ?? k),
    title: b.title,
    rows: b.rows,
  }));
}

type Values = Readonly<Record<string, unknown>>;

export { currentOf };

const boolCopy = (row: SheetRow, on: boolean) =>
  isSwitchRow(row.group)
    ? on
      ? 'custom.setup.groupOn'
      : 'custom.setup.groupOff'
    : on
      ? 'custom.setup.on'
      : 'custom.setup.off';

export function rowPreview(row: SheetRow, values: Values = {}): string {
  const members = row.group.members.map((o) => ({ ...o, value: currentOf(o, values) }));
  const text =
    members.length > 1 || members[0]?.key !== row.id
      ? (groupPreview({ id: row.id, members }) ?? '')
      : typeof members[0]?.value === 'boolean'
        ? t(boolCopy(row, members[0].value))
        : String(members[0]?.value ?? '')
            .replace(/\s+/g, ' ')
            .trim();
  if (text) return text;
  if (isImageRow(row)) return t('custom.setup.noImage');
  return members.some((o) => o.value === '') ? t('custom.setup.blank') : '';
}

export const isImageRow = (r: SheetRow) => r.group.members.some((o) => o.kind === 'image');
const hasImage = (rows: readonly SheetRow[]) => rows.some(isImageRow);

// 이미지는 친구가 바꿀 수 없어 member여도 owner로 표시.
export function rowsReach(d: CustomDraft, rows: readonly SheetRow[]): Reach | undefined {
  const [first, ...rest] = rows.map((r) => groupReach(d, r.group));
  const r = rest.every((x) => x === first) ? first : undefined;
  return r === 'member' && hasImage(rows) ? 'owner' : r;
}

const REACH_COPY = {
  fixed: ['custom.reach.fixed', 'custom.reach.fixedMeaning'],
  owner: ['custom.reach.owner', 'custom.reach.ownerMeaning'],
  member: ['custom.reach.member', 'custom.reach.memberMeaning'],
} as const;
export const reachTag = (r: Reach | undefined) => ({
  tag: r ? t(REACH_COPY[r][0]) : '—',
  tone: ({ fixed: 'quiet', owner: 'soft', member: 'solid' } as const)[r ?? 'fixed'],
});
export const reachChoices = (rows: readonly SheetRow[]) =>
  REACHES.map((value) => {
    const off = value === 'member' && hasImage(rows);
    return {
      value,
      label: t(REACH_COPY[value][0]),
      desc: t(off ? 'custom.reach.imageOnly' : REACH_COPY[value][1]),
      disabled: off,
    };
  });

export function filterSections(sections: readonly SheetSection[], query: string, values: Values = {}): SheetSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...sections];
  const hit = (r: SheetRow) => {
    const text = `${r.haystack} ${rowPreview(r, values).toLowerCase()}`;
    return words.every((w) => text.includes(w));
  };
  return sections.map((s) => ({ ...s, rows: s.rows.filter(hit) })).filter((s) => s.rows.length);
}
