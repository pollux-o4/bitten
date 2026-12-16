// CUS-001
import { type CustomDto, memberKeysOf } from '@bitten/contracts';

// SHARE-001 6
export type Reach = 'fixed' | 'owner' | 'member';
export const REACHES: readonly Reach[] = ['fixed', 'owner', 'member'];

type Saved = Pick<CustomDto, 'name' | 'exposed' | 'memberExposed'> & Partial<Pick<CustomDto, 'values'>>;
export interface CustomDraft {
  name: string;
  reach: ReadonlyMap<string, Exclude<Reach, 'fixed'>>;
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

const layers = (d: CustomDraft, optionKeys: readonly string[]) => ({
  exposed: optionKeys.filter((k) => d.reach.has(k)),
  memberExposed: optionKeys.filter((k) => d.reach.get(k) === 'member'),
  values: Object.fromEntries(optionKeys.filter((k) => k in d.values).map((k) => [k, d.values[k]])),
});

const sameValues = (a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && Object.is(a[k], b[k]));
};

export function isDirty(c: Saved, d: CustomDraft): boolean {
  const before = draftOf(c);
  return (
    d.name !== c.name ||
    d.reach.size !== before.reach.size ||
    [...d.reach].some(([k, r]) => before.reach.get(k) !== r) ||
    !sameValues(before.values, d.values)
  );
}

export const openCount = (d: CustomDraft) => d.reach.size;

export function savedFields(
  d: CustomDraft,
  optionKeys: readonly string[],
): Required<Pick<CustomDto, 'name' | 'exposed' | 'memberExposed' | 'values'>> | undefined {
  const name = d.name.trim();
  return name ? { name, ...layers(d, optionKeys) } : undefined;
}
