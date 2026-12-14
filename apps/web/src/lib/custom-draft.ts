// CUS-001 편집 시트의 편집본 규칙(화면과 분리한 순수 함수). 저장 전까지 커스텀은 그대로다.
import { type CustomDto, memberKeysOf } from '@bitten/contracts';

/** 칸 하나가 누구까지 바뀌는가. 순서가 곧 포함 관계: 친구가 바꾸면 방장도 바꾼다(SHARE-001 6). */
export type Reach = 'fixed' | 'owner' | 'member';
export const REACHES: readonly Reach[] = ['fixed', 'owner', 'member'];

type Saved = Pick<CustomDto, 'name' | 'exposed' | 'memberExposed'> & Partial<Pick<CustomDto, 'values'>>;
export interface CustomDraft {
  name: string;
  /** 고정이 아닌 칸만 둔다. 없는 키는 fixed. */
  reach: ReadonlyMap<string, Exclude<Reach, 'fixed'>>;
  /** 커스텀이 정한 값(고정 칸은 이 값으로, 열린 칸은 이 값에서 시작). 없는 키는 워크플로 값. */
  values: Readonly<Record<string, unknown>>;
}

export function draftOf(c: Saved): CustomDraft {
  const member = new Set(memberKeysOf(c));
  return {
    name: c.name,
    reach: new Map(c.exposed.map((k) => [k, member.has(k) ? 'member' : 'owner'])),
    values: { ...c.values },
  };
}

export const reachOf = (d: CustomDraft, key: string): Reach => d.reach.get(key) ?? 'fixed';

export function withReach(d: CustomDraft, key: string, reach: Reach): CustomDraft {
  const next = new Map(d.reach);
  if (reach === 'fixed') next.delete(key);
  else next.set(key, reach);
  return { ...d, reach: next };
}

export const withValue = (d: CustomDraft, key: string, value: unknown): CustomDraft => ({
  ...d,
  values: { ...d.values, [key]: value },
});

/** 편집본 → 저장 모양. 순서는 그래프 옵션 순서(화면 배치가 그래프 흐름과 같다). 친구 칸은 구조상 방장 칸의 부분집합. O(옵션 수). */
const layers = (d: CustomDraft, optionKeys: readonly string[]) => ({
  exposed: optionKeys.filter((k) => d.reach.has(k)),
  memberExposed: optionKeys.filter((k) => d.reach.get(k) === 'member'),
  values: Object.fromEntries(optionKeys.filter((k) => k in d.values).map((k) => [k, d.values[k]])),
});

const sameValues = (a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && Object.is(a[k], b[k]));
};

/** 열 때와 다르면 고친 것: 닫을 때 버릴지 묻는다. 순서는 상관없다. */
export function isDirty(c: Saved, d: CustomDraft): boolean {
  const before = draftOf(c);
  return (
    d.name !== c.name ||
    d.reach.size !== before.reach.size ||
    [...d.reach].some(([k, r]) => before.reach.get(k) !== r) ||
    !sameValues(before.values, d.values)
  );
}

/** 홈에 보일 칸 수(나·친구). 저장 버튼이 미리 알린다. */
export const openCount = (d: CustomDraft) => d.reach.size;

/** 저장할 값: 이름은 다듬는다. 이름이 비면 저장할 수 없다. */
export function savedFields(
  d: CustomDraft,
  optionKeys: readonly string[],
): Required<Pick<CustomDto, 'name' | 'exposed' | 'memberExposed' | 'values'>> | undefined {
  const name = d.name.trim();
  return name ? { name, ...layers(d, optionKeys) } : undefined;
}
