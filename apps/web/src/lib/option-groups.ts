// CUS-001 편집 시트 묶음: 객체 값 안 칸(WF-002 `#/` 키)은 배열 원소 하나(예: 박스 1)가 한 줄이다.
// 비전공자가 고르는 단위는 "박스 하나"라서, 위치·크기 숫자와 구조 칸은 줄에 넣지 않고 고정으로 둔다(ComfyUI에서 고친다).
import type { WorkflowOptionDto } from '@bitten/contracts';
import { type CustomDraft, type Reach, reachOf, withReach } from './custom-draft';

type Opt = Pick<WorkflowOptionDto, 'key' | 'kind' | 'role' | 'value'> & { input?: string };

/** 상자 편집기의 종류 표시처럼 값이 화면 구조를 정하는 칸. 사람이 고치는 글이 아니다. */
const STRUCTURAL = new Set(['type']);
const last = (key: string) => key.slice(key.lastIndexOf('/') + 1);

/** 묶음 id: `#/` 경로의 첫 순번까지(`25.s#/__value__/0/text` → `25.s#/__value__/0`). 객체 밖 칸은 자기 자신. */
export function groupOf(key: string): string {
  const hash = key.indexOf('#/');
  if (hash < 0) return key;
  const parts = key.slice(hash + 2).split('/');
  const i = parts.findIndex((p) => /^\d+$/.test(p));
  return i < 0 ? key : `${key.slice(0, hash)}#/${parts.slice(0, i + 1).join('/')}`;
}

export interface OptionGroup<T extends Opt = Opt> {
  readonly id: string;
  /** 고정·나·친구가 함께 바뀌는 칸(묶음 밖 칸이면 자기 하나). */
  readonly members: readonly T[];
}

/** 같은 묶음끼리, 처음 나온 순서대로. 묶음 안에서는 글 칸만 남긴다. O(n). */
export function groupsOf<T extends Opt>(options: readonly T[]): OptionGroup<T>[] {
  const out = new Map<string, T[]>();
  for (const o of options) {
    const id = groupOf(o.key);
    const nested = id !== o.key;
    if (nested && (o.kind !== 'text' || STRUCTURAL.has(last(o.key)))) continue;
    const list = out.get(id);
    if (list) list.push(o);
    else out.set(id, [o]);
  }
  return [...out].map(([id, members]) => ({ id, members }));
}

/** 묶음의 범위: 모두 같으면 그 값, 섞였으면 undefined(화면은 아무것도 고르지 않은 상태). */
export function groupReach(d: CustomDraft, g: OptionGroup): Reach | undefined {
  const [first, ...rest] = g.members.map((o) => reachOf(d, o.key));
  return rest.every((r) => r === first) ? first : undefined;
}

export const withGroupReach = (d: CustomDraft, g: OptionGroup, reach: Reach): CustomDraft =>
  g.members.reduce((acc, o) => withReach(acc, o.key, reach), d);

/**
 * 같이 열기를 권할 묶음: 친구가 프롬프트를 바꿀 수 있는데, 프롬프트 역할 글이 고정으로 남은 묶음.
 * 그 글이 친구 프롬프트보다 결과를 더 정한다(예: 박스 글이 포스터 글자를 정함). 권하기만 하고 막지 않는다.
 */
export function suggestedGroups<T extends Opt>(d: CustomDraft, groups: readonly OptionGroup<T>[]): OptionGroup<T>[] {
  const memberPrompt = groups.some((g) => g.members.some((o) => o.role === 'prompt' && reachOf(d, o.key) === 'member'));
  if (!memberPrompt) return [];
  return groups.filter((g) => g.members.some((o) => o.role === 'prompt' && reachOf(d, o.key) === 'fixed'));
}

/** 묶음 이름에 붙일 지금 글(박스 1 · MOSS). 글이 없으면 undefined. */
export function groupPreview(g: OptionGroup): string | undefined {
  const text = g.members.find((o) => o.role === 'prompt' && typeof o.value === 'string' && o.value.trim());
  return text ? String(text.value).replace(/\s+/g, ' ').trim() : undefined;
}
