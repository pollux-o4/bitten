// SHARE-002: 믿음 수준 → Tailscale 쪽 준비(순수). 수준·이름·단계를 바꿀 때 고치는 곳은 표 REACH 하나다.

/** 안내 한 단계 = 문구 사전 키(인자 없는 문장). */
type ReachStep =
  | 'share.reach.selfOnly'
  | 'share.reach.shareDevice'
  | 'share.reach.pasteRule'
  | 'share.reach.needTailscale'
  | 'share.reach.sendInvite';

/** 접근 규칙 단계 자리. 실행 중 주소가 있으면 붙여넣기, 없으면 연결 안내가 된다. */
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
/** 화면 순서(믿음이 큰 쪽 → 작은 쪽)와 이름. */
export const TRUSTS = (Object.keys(REACH) as Trust[]).map((id) => ({ id, name: REACH[id].name, note: REACH[id].note }));

export interface Reach {
  invite: boolean;
  steps: readonly ReachStep[];
  /** 붙여넣을 접근 규칙(JSON). 필요 없거나 주소를 모르면 없다. */
  acl?: string;
}

/** `tailscale serve`가 여는 HTTPS 포트(UI-008). */
const SERVE_PORT = 443;

/** 내 계정 기기는 그대로, 공유받은 사람은 이 PC의 serve 포트만. */
const sharedAcl = (ip: string) =>
  JSON.stringify(
    {
      acls: [
        { action: 'accept', src: ['autogroup:member'], dst: ['*:*'] },
        { action: 'accept', src: ['autogroup:shared'], dst: [`${ip}:${SERVE_PORT}`] },
      ],
    },
    null,
    2,
  );

/** 고르기 전(undefined)은 초대 없음. 규칙 자리는 주소가 있으면 붙여넣기+규칙, 없으면 연결 안내. O(단계 수). */
export function reachFor(trust: Trust | undefined, ip: string | undefined): Reach {
  if (!trust) return { invite: false, steps: [] };
  const def: ReachDef = REACH[trust];
  const steps = def.steps.map((s) => (s !== RULE ? s : ip ? 'share.reach.pasteRule' : 'share.reach.needTailscale'));
  return def.steps.includes(RULE) && ip
    ? { invite: def.invite, steps, acl: sharedAcl(ip) }
    : { invite: def.invite, steps };
}

const TRUST_KEY = 'bitten-share-trust';
/** 고른 믿음 수준을 이 기기에 기억한다(SHARE-002). 모르는 값·읽기 실패는 고르기 전으로. */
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
