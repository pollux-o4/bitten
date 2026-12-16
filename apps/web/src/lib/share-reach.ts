import { SERVE_PORT_DEFAULT } from '@bitten/contracts';
// SHARE-002
export type ReachStep =
  | 'share.reach.selfOnly'
  | 'share.reach.shareDevice'
  | 'share.reach.pasteRule'
  | 'share.reach.needTailscale'
  | 'share.reach.sendInvite';

const RULE = 'rule';
type Slot = ReachStep | typeof RULE;

interface ReachDef {
  name: 'share.reach.self' | 'share.reach.close' | 'share.reach.stranger';
  note: 'share.reach.selfNote' | 'share.reach.closeNote' | 'share.reach.strangerNote';
  invite: boolean;
  steps: readonly Slot[];
}
const DEVICE = 'share.reach.shareDevice';
const INVITE = 'share.reach.sendInvite';
const REACH = {
  self: { name: 'share.reach.self', note: 'share.reach.selfNote', invite: false, steps: ['share.reach.selfOnly'] },
  close: { name: 'share.reach.close', note: 'share.reach.closeNote', invite: true, steps: [DEVICE, INVITE] },
  stranger: {
    name: 'share.reach.stranger',
    note: 'share.reach.strangerNote',
    invite: true,
    steps: [DEVICE, RULE, INVITE],
  },
} as const satisfies Record<string, ReachDef>;

export type Trust = keyof typeof REACH;
export const TRUSTS = (Object.keys(REACH) as Trust[]).map((id) => ({ id, name: REACH[id].name, note: REACH[id].note }));

export interface Reach {
  invite: boolean;
  steps: readonly ReachStep[];
  acl?: string;
}

// SHARE-012: 내 계정은 전체, 공유자는 이 PC의 serve 포트만 허용.
const sharedAcl = (ip: string, port: number) =>
  JSON.stringify(
    {
      acls: [
        { action: 'accept', src: ['autogroup:member'], dst: ['*:*'] },
        { action: 'accept', src: ['autogroup:shared'], dst: [`${ip}:${port}`] },
      ],
    },
    null,
    2,
  );

export function reachFor(trust: Trust | undefined, ip: string | undefined, port = SERVE_PORT_DEFAULT): Reach {
  if (!trust) return { invite: false, steps: [] };
  const def: ReachDef = REACH[trust];
  const steps = def.steps.map((s) => (s !== RULE ? s : ip ? 'share.reach.pasteRule' : 'share.reach.needTailscale'));
  const base = { invite: def.invite, steps };
  return def.steps.includes(RULE) && ip ? { ...base, acl: sharedAcl(ip, port) } : base;
}

const TRUST_KEY = 'bitten-share-trust';
export function loadTrust(store: Pick<Storage, 'getItem'> = localStorage): Trust | undefined {
  try {
    const v = store.getItem(TRUST_KEY);
    return v && Object.hasOwn(REACH, v) ? (v as Trust) : undefined;
  } catch {
    return undefined;
  }
}
export function saveTrust(
  trust: Trust | undefined,
  store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage,
): void {
  try {
    if (trust) store.setItem(TRUST_KEY, trust);
    else store.removeItem(TRUST_KEY);
  } catch {
    // 기억 실패: 다음에 다시 고르면 된다.
  }
}

export type StepState = 'done' | 'current' | 'next';
interface StepFacts {
  invited: boolean;
  // SHARE-012
  linked: boolean;
  acked: ReadonlySet<string>;
}
const STEP_FACT: Partial<Record<ReachStep, 'invited' | 'linked'>> = {
  'share.reach.shareDevice': 'linked',
  'share.reach.sendInvite': 'invited',
};
export const isManual = (step: ReachStep) => !STEP_FACT[step];

export function stepStates(steps: readonly ReachStep[], facts: StepFacts): StepState[] {
  const done = (s: ReachStep) => {
    const f = STEP_FACT[s];
    return f ? facts[f] : facts.acked.has(s);
  };
  const last = steps.findLastIndex(done);
  const cur = last + 1;
  return steps.map((_, i) => (i <= last ? 'done' : i === cur ? 'current' : 'next'));
}

export const STEP_LINK: Partial<Record<ReachStep, string>> = {
  'share.reach.shareDevice': 'https://login.tailscale.com/admin/machines',
};
