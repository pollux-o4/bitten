// NOTI-002: 기기(브라우저 Push)와 host(구독 API)를 잇는 두 포트. 판단은 permission.ts, 여기는 입출력만.
import {
  API,
  apiPath,
  type NotifyKind,
  type PushKeyDto,
  type PushSubscriptionDto,
  type PushSubscriptionRefDto,
} from '@bitten/contracts';
import { request } from '../http';
import { isIos } from '../install/browser';
import type { NotifyEnv } from './permission';

/** host 쪽 구독(Strategy: 방장·참여자 경로만 다르다). */
export interface PushApi {
  key(): Promise<PushKeyDto>;
  save(dto: PushSubscriptionDto): Promise<PushSubscriptionRefDto>;
  remove(id: string): Promise<void>;
}

const pushApiAt = (key: string, list: string, item: string): PushApi => ({
  key: () => request<PushKeyDto>(key),
  save: (dto) => request<PushSubscriptionRefDto>(list, 'POST', dto),
  remove: (id) => request<void>(apiPath(item, { id }), 'DELETE'),
});

export const pushApi = {
  owner: pushApiAt(API.pushKey, API.pushSubscriptions, API.pushSubscription),
  member: pushApiAt(API.memberPushKey, API.memberPushSubscriptions, API.memberPushSubscription),
} satisfies Record<'owner' | 'member', PushApi>;

/** 이 기기의 Push 능력. 테스트·스토리는 가짜로 바꾼다. */
export interface PushDevice {
  env(subscribed: boolean): Promise<NotifyEnv>;
  /** 반드시 사용자 손짓 안에서 부른다(브라우저 권한 창). */
  request(): Promise<NotificationPermission>;
  subscribe(key: string): Promise<{ endpoint: string; keys: { p256dh: string; auth: string } }>;
  hasSubscription(): Promise<boolean>;
  unsubscribe(): Promise<void>;
}

const b64urlBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const registration = async (): Promise<ServiceWorkerRegistration | undefined> =>
  'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined;

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const browserDevice: PushDevice = {
  async env(subscribed) {
    const reg = await registration();
    return {
      push: !!reg && 'PushManager' in window && 'Notification' in window,
      ios: isIos(navigator),
      standalone: isStandalone(),
      permission: 'Notification' in window ? Notification.permission : 'default',
      subscribed,
    };
  },
  request: () => Notification.requestPermission(),
  async subscribe(key) {
    const reg = await registration();
    if (!reg) throw new Error('no service worker');
    const existing = await reg.pushManager.getSubscription();
    const sub =
      existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(key) }));
    const json = sub.toJSON();
    return { endpoint: sub.endpoint, keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' } };
  },
  async hasSubscription() {
    return !!(await (await registration())?.pushManager.getSubscription());
  },
  async unsubscribe() {
    await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
  },
};

export const subscriptionOf = (
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  kinds: readonly NotifyKind[],
): PushSubscriptionDto => ({ endpoint: sub.endpoint, keys: sub.keys, kinds: [...kinds] });
