// CUS-001 편집 시트의 편집본 규칙(화면과 분리한 순수 함수). 저장 전까지 커스텀은 그대로다.
import type { CustomDto } from '@bitten/contracts';

export interface CustomDraft {
  name: string;
  exposed: ReadonlySet<string>;
}

export const draftOf = (c: Pick<CustomDto, 'name' | 'exposed'>): CustomDraft => ({
  name: c.name,
  exposed: new Set(c.exposed),
});

/** 열 때와 다르면 고친 것: 닫을 때 버릴지 묻는다. 순서는 상관없다. O(노출 수). */
export const isDirty = (c: Pick<CustomDto, 'name' | 'exposed'>, d: CustomDraft) =>
  d.name !== c.name || d.exposed.size !== c.exposed.length || c.exposed.some((k) => !d.exposed.has(k));

/** 저장할 값: 이름은 다듬고, 노출 순서는 그래프 옵션 순서(화면 배치가 그래프 흐름과 같다). 이름이 비면 저장할 수 없다. */
export function savedFields(
  d: CustomDraft,
  optionKeys: readonly string[],
): Pick<CustomDto, 'name' | 'exposed'> | undefined {
  const name = d.name.trim();
  return name ? { name, exposed: optionKeys.filter((k) => d.exposed.has(k)) } : undefined;
}
