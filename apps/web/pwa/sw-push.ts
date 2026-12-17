// NOTI-002 7·8 · NOTI-003: 서비스 워커 어댑터. 판단은 sw-core(순수), 여기는 self·clients·registration 연결만.
// 빌드가 이 파일을 한 덩어리(iife)로 묶어 sw.js 앞에 붙인다(pwa/plugin.ts).
import {
  cacheStore,
  type Notice,
  type NoticeText,
  onClick,
  onPush,
  type SwMessage,
} from '../src/lib/notify/sw-core.ts';

declare const __NOTIFY_TEXT__: NoticeText;

// DOM 타입과 겹치지 않게 서비스 워커 쪽에서 쓰는 만큼만 적는다.
interface WindowClientLike {
  visibilityState: DocumentVisibilityState;
  focused: boolean;
  postMessage(msg: SwMessage): void;
  focus(): Promise<unknown>;
}
interface SwEvent extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface PushEventLike extends SwEvent {
  data: { json(): unknown } | null;
}
interface ClickEventLike extends SwEvent {
  notification: Notification;
}
interface SwScope {
  addEventListener(type: 'push', fn: (e: PushEventLike) => void): void;
  addEventListener(type: 'notificationclick', fn: (e: ClickEventLike) => void): void;
  clients: {
    matchAll(o: { type: 'window'; includeUncontrolled: boolean }): Promise<readonly WindowClientLike[]>;
    openWindow(url: string): Promise<unknown>;
  };
  registration: {
    showNotification(title: string, options: NotificationOptions): Promise<void>;
    getNotifications(o: { tag: string }): Promise<readonly Notification[]>;
  };
  navigator: { setAppBadge?(n: number): Promise<void>; clearAppBadge?(): Promise<void> };
}
const sw = self as unknown as SwScope;

const windows = () => sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
const readJson = (e: PushEventLike): unknown => {
  try {
    return e.data?.json();
  } catch {
    return undefined;
  }
};

const env = {
  store: cacheStore(caches, navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'),
  text: __NOTIFY_TEXT__,
  visible: async () => (await windows()).some((c) => c.visibilityState === 'visible'),
  tell: async (msg: SwMessage) => {
    for (const c of await windows()) c.postMessage(msg);
  },
  shownCount: async (tag: string) =>
    Math.max(0, ...(await sw.registration.getNotifications({ tag })).map((n) => Number(n.data?.count) || 0)),
  show: (n: Notice) => sw.registration.showNotification(n.title, n.options),
  badge: async (count: number) => {
    await (count ? sw.navigator.setAppBadge?.(count) : sw.navigator.clearAppBadge?.())?.catch(() => undefined);
  },
};

sw.addEventListener('push', (e) => e.waitUntil(onPush(env, readJson(e))));

sw.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    onClick(
      {
        focus: async (hash) => {
          const list = await windows();
          const c = list.find((w) => w.focused) ?? list[0];
          if (!c) return false;
          c.postMessage({ type: 'bitten-open', hash });
          await c.focus();
          return true;
        },
        open: (url) => sw.clients.openWindow(url),
      },
      e.notification.data,
    ),
  );
});
