// NOTI-002 7·8 · NOTI-003 2: 앱 셸 연결. 역할별 인스턴스 하나, 서비스 워커 소식 → 토스트·주소, 보이면 배지 비우기.
import { NOTIFY_RULES, type NotifyKind, NotifyPayload } from '@bitten/contracts';
import { locale, tKey } from '@bitten/ui';
import * as v from 'valibot';
import { notify as toast } from '../toast';
import { createNotify, type Notify } from '.';
import { KIND_COPY } from './copy';
import { browserDevice, pushApi } from './push';
import { cacheStore, type SwMessage, seen } from './sw-core';

let current: Notify | undefined;

/** 스토리·테스트는 가짜 포트로 만든 인스턴스를 꽂는다. */
export const setNotify = (n: Notify): Notify => (current = n);

export function useNotify(): Notify {
  current ??= createNotify({ device: browserDevice, api: pushApi.owner, storage: localStorage, now: Date.now });
  return current;
}

const go = (hash: string) => {
  if (location.hash !== `#${hash}`) location.hash = hash;
};

function onMessage(e: MessageEvent<SwMessage>) {
  const m = e.data;
  if (m?.type === 'bitten-open') return go(m.hash);
  if (m?.type !== 'bitten-notify') return;
  const p = v.safeParse(NotifyPayload, m.payload);
  if (!p.success) return;
  const hash = NOTIFY_RULES[p.output.kind].hash(p.output.ref);
  toast({
    message: tKey(KIND_COPY[p.output.kind].title),
    action: { label: tKey('notify.toast.view'), run: () => go(hash) },
  });
}

const badge = async (n: number) => {
  const nav = navigator as Navigator & { setAppBadge?(n: number): Promise<void>; clearAppBadge?(): Promise<void> };
  await (n ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => undefined);
};

/** 앱이 보이는 순간마다: 배지 0, 서비스 워커가 쓸 언어 남기기. */
const markSeen = () => {
  if (document.visibilityState !== 'visible' || !('caches' in window)) return;
  void seen(cacheStore(caches), locale(), badge).catch(() => undefined);
};

export function startNotify(role: 'owner' | 'member'): Notify {
  const n = setNotify(
    createNotify({ device: browserDevice, api: pushApi[role], storage: localStorage, now: Date.now }),
  );
  navigator.serviceWorker?.addEventListener('message', onMessage);
  document.addEventListener('visibilitychange', markSeen);
  markSeen();
  void n.resync().catch(() => undefined);
  return n;
}
