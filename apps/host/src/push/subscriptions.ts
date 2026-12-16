// NOTI-002: 푸시 구독 레코드 저장·삭제.
import type { NotifyKind, PushSubscriptionDto, PushSubscriptionRefDto } from '@bitten/contracts';
import type { Store } from '../store.ts';
import { sha256Hex } from './crypto.ts';
import type { PushSubscriptionRecord } from './records.ts';

function subscriptionId(endpoint: string): string {
  return sha256Hex(endpoint).slice(0, 32);
}

/** 구독을 등록하거나 같은 endpoint면 덮어쓴다. */
export function upsertSubscription(
  store: Store,
  who: string,
  dto: PushSubscriptionDto,
  now: () => number,
): PushSubscriptionRefDto {
  const id = subscriptionId(dto.endpoint);
  const existing = store.pushSubscriptions.get(id);
  const record: PushSubscriptionRecord = {
    id,
    createdAt: existing?.createdAt ?? now(),
    who,
    endpoint: dto.endpoint,
    keys: { p256dh: dto.keys.p256dh, auth: dto.keys.auth },
    kinds: [...dto.kinds],
  };
  store.pushSubscriptions.save(record);
  return { id, kinds: record.kinds };
}

/** 자기(who) 소유 구독만 지운다. 없으면 false. */
export function deleteSubscription(store: Store, who: string, id: string): boolean {
  const existing = store.pushSubscriptions.get(id);
  if (!existing || existing.who !== who) return false;
  store.pushSubscriptions.remove(id);
  return true;
}

/** 참여자 retire 시 해당 member의 모든 구독을 지운다. */
export function removeMemberSubscriptions(store: Store, memberId: string): void {
  for (const sub of store.pushSubscriptions.list()) {
    if (sub.who === memberId) store.pushSubscriptions.remove(sub.id);
  }
}
