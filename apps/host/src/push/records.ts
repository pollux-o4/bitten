// NOTI-002: host가 저장하는 푸시 기록(구독·VAPID 키). 저장소(store.ts)와 push 모듈이 함께 본다.
import type { NotifyKind } from '@bitten/contracts';

export interface PushSubscriptionRecord {
  id: string;
  createdAt: number;
  who: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  kinds: NotifyKind[];
}

export interface VapidKeyRecord {
  id: string;
  createdAt: number;
  publicKey: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}
