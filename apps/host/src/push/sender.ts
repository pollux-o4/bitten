// NOTI-002: 웹 푸시 전송 포트와 실제(HTTP)·가짜(메모리) 구현.
import type { NOTIFY_RULES, NotifyKind, NotifyPayload } from '@bitten/contracts';
import type { Store } from '../store.ts';
import { encryptWebPush, sha256B64u } from './crypto.ts';
import type { PushSubscriptionRecord } from './records.ts';
import { getOrCreateVapidKeys, signVapidJwt } from './vapid.ts';

type PushRule = (typeof NOTIFY_RULES)[NotifyKind];
type PushSendResult = 'ok' | 'gone' | 'failed';

export interface PushPort {
  send(sub: PushSubscriptionRecord, payload: NotifyPayload, rule: PushRule): Promise<PushSendResult>;
}

const SEND_TIMEOUT_MS = 10_000;

/** RFC 8291 + RFC 8292 실제 HTTP 푸시 전송. */
export function createHttpPushPort(deps: {
  store: Store;
  now: () => number;
  fetch?: typeof globalThis.fetch;
}): PushPort {
  const doFetch = deps.fetch ?? globalThis.fetch;
  let cachedKeys: ReturnType<typeof getOrCreateVapidKeys> | undefined;
  return {
    async send(sub, payload, rule) {
      try {
        cachedKeys ??= getOrCreateVapidKeys(deps.store, deps.now);
        const keys = cachedKeys;
        const jwt = signVapidJwt({
          endpoint: sub.endpoint,
          privateJwk: keys.privateJwk,
          nowSec: Math.floor(deps.now() / 1000),
        });
        const body = encryptWebPush({
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          plaintext: Buffer.from(JSON.stringify(payload), 'utf8'),
        });
        const topic = sha256B64u(rule.group(payload.ref)).slice(0, 32);
        const res = await doFetch(sub.endpoint, {
          method: 'POST',
          headers: {
            Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
            TTL: String(rule.ttl),
            Urgency: rule.urgency,
            Topic: topic,
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
          },
          body: Buffer.from(body),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        if (res.status === 404 || res.status === 410) return 'gone';
        if (res.ok) return 'ok';
        console.warn(`[push] failed ${res.status} for ${sub.id}`);
        return 'failed';
      } catch (err) {
        console.warn(`[push] error for ${sub.id}`, err);
        return 'failed';
      }
    },
  };
}

export interface MemoryPushPort extends PushPort {
  readonly sent: Array<{ subId: string; payload: NotifyPayload }>;
  setResult(subId: string, result: PushSendResult): void;
}

/** 테스트용 가짜 푸시 전송기. */
export function createMemoryPushPort(): MemoryPushPort {
  const sent: Array<{ subId: string; payload: NotifyPayload }> = [];
  const results = new Map<string, PushSendResult>();
  return {
    sent,
    setResult(subId, result) {
      results.set(subId, result);
    },
    async send(sub, payload) {
      sent.push({ subId: sub.id, payload });
      return results.get(sub.id) ?? 'ok';
    },
  };
}
