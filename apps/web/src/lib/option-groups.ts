// CUS-001 · WF-002: 객체 배열 원소(박스) 단위로 묶고, 위치·크기 숫자와 구조 칸은 고정으로 둔다.
import type { WorkflowOptionDto } from '@bitten/contracts';
import { type CustomDraft, type Reach, reachOf, withReach } from './custom-draft';

type Opt = Pick<WorkflowOptionDto, 'key' | 'kind' | 'role' | 'value'> &
  Partial<Pick<WorkflowOptionDto, 'input' | 'label' | 'hint'>>;

function groupOf(key: string): string {
  const hash = key.indexOf('#/');
  if (hash < 0) return key;
  const parts = key.slice(hash + 2).split('/');
  const i = parts.findIndex((p) => /^\d+$/.test(p));
  return i < 0 ? key : `${key.slice(0, hash)}#/${parts.slice(0, i + 1).join('/')}`;
}

export interface OptionGroup<T extends Opt = Opt> {
  readonly id: string;
  readonly members: readonly T[];
}

const slotOf = (key: string, group: string) => `${group.slice(0, group.lastIndexOf('/'))}|${key.slice(group.length)}`;

// 원소가 둘 이상일 때 모든 원소에서 값이 같은 text 칸(프롬프트 제외)은 형식 표시로 간주해 숨긴다.
function structuralSlots(options: readonly Opt[]): Set<string> {
  const seen = new Map<string, { value: unknown; count: number; same: boolean }>();
  for (const o of options) {
    const g = groupOf(o.key);
    if (g === o.key || o.kind !== 'text' || o.role === 'prompt') continue;
    const slot = slotOf(o.key, g);
    const s = seen.get(slot);
    if (!s) seen.set(slot, { value: o.value, count: 1, same: true });
    else seen.set(slot, { value: s.value, count: s.count + 1, same: s.same && s.value === o.value });
  }
  return new Set([...seen].filter(([, s]) => s.count > 1 && s.same).map(([slot]) => slot));
}

export function groupsOf<T extends Opt>(options: readonly T[]): OptionGroup<T>[] {
  const structural = structuralSlots(options);
  const out = new Map<string, T[]>();
  for (const o of options) {
    const id = groupOf(o.key);
    const nested = id !== o.key;
    if (nested && (o.kind !== 'text' || structural.has(slotOf(o.key, id)))) continue;
    const list = out.get(id);
    if (list) list.push(o);
    else out.set(id, [o]);
  }
  return [...out].map(([id, members]) => ({ id, members }));
}

export function groupReach(d: CustomDraft, g: OptionGroup): Reach | undefined {
  const [first, ...rest] = g.members.map((o) => reachOf(d, o.key));
  return rest.every((r) => r === first) ? first : undefined;
}

export const withGroupReach = (d: CustomDraft, g: OptionGroup, reach: Reach): CustomDraft =>
  g.members.reduce((acc, o) => withReach(acc, o.key, reach), d);

export function groupPreview(g: OptionGroup): string | undefined {
  const text = g.members.find((o) => o.role === 'prompt' && typeof o.value === 'string' && o.value.trim());
  return text ? String(text.value).replace(/\s+/g, ' ').trim() : undefined;
}
