// NOTI-002 7·8 · NOTI-003: 서비스 워커의 푸시·클릭 처리. self를 모르는 순수 핵심(Ports & Adapters):
// 서비스 워커(pwa/sw-push.ts)와 앱(배지 비우기)이 같은 함수를 쓰고, 둘의 공유 상태는 Cache Storage 한 칸.
import { NOTIFY_RULES, NotifyPayload } from '@bitten/contracts';
import * as v from 'valibot';
import type { KindText } from './copy';

export type NoticeLocale = 'ko' | 'en';
export interface DeviceNotice {
  badge: number;
  locale: NoticeLocale;
}
const NOTICE_CACHE = 'bitten-notify';
const NOTICE_KEY = '/__bitten/notify-state';
const FIRST: DeviceNotice = { badge: 0, locale: 'ko' };

export interface NoticeStore {
  read(): Promise<DeviceNotice>;
  write(next: DeviceNotice): Promise<void>;
}

export function cacheStore(caches: CacheStorage, fallback: NoticeLocale = FIRST.locale): NoticeStore {
  return {
    async read() {
      const hit = await (await caches.open(NOTICE_CACHE)).match(NOTICE_KEY);
      const raw = (await hit?.json().catch(() => undefined)) as Partial<DeviceNotice> | undefined;
      return {
        badge: typeof raw?.badge === 'number' ? raw.badge : FIRST.badge,
        locale: raw?.locale === 'en' || raw?.locale === 'ko' ? raw.locale : fallback,
      };
    },
    async write(next) {
      const body = JSON.stringify(next);
      await (await caches.open(NOTICE_CACHE)).put(
        NOTICE_KEY,
        new Response(body, { headers: { 'content-type': 'application/json' } }),
      );
    },
  };
}

export type SwMessage = { type: 'bitten-notify'; payload: NotifyPayload } | { type: 'bitten-open'; hash: string };

export type NoticeText = Readonly<Record<NoticeLocale, KindText>>;

export interface Notice {
  title: string;
  options: NotificationOptions & { renotify?: boolean; timestamp?: number; data: { hash: string; count: number } };
}

const ICON = '/icons/icon-192.png';
const BADGE_ICON = '/icons/icon-monochrome-512.png';

function noticeOf(p: NotifyPayload, before: number, text: KindText): Notice {
  const rule = NOTIFY_RULES[p.kind];
  const count = before + 1;
  const { title, body: one, many } = text[p.kind];
  const body = count > 1 && many ? many.replace('{count}', String(count)) : one;
  return {
    title: title || 'bitten',
    options: {
      body,
      tag: rule.group(p.ref),
      // 급한 것(완료·메시지)만 다시 울린다. 좋아요가 쌓일 때마다 울리지 않는다.
      renotify: rule.urgency === 'high',
      icon: ICON,
      badge: BADGE_ICON,
      timestamp: p.at,
      data: { hash: rule.hash(p.ref), count },
    },
  };
}

export interface PushEnv {
  store: NoticeStore;
  text: NoticeText;
  visible(): Promise<boolean>;
  tell(msg: SwMessage): Promise<void>;
  shownCount(tag: string): Promise<number>;
  show(n: Notice): Promise<void>;
  badge(count: number): Promise<void>;
}

/** 푸시 하나. 모르는 모양은 버린다(외부 서버를 지나온 값). 보이는 동안은 앱에 넘기고 세지 않는다. */
export async function onPush(env: PushEnv, raw: unknown): Promise<void> {
  const parsed = v.safeParse(NotifyPayload, raw);
  if (!parsed.success) return;
  const payload = parsed.output;
  if (await env.visible()) return env.tell({ type: 'bitten-notify', payload });
  const state = await env.store.read();
  const before = await env.shownCount(NOTIFY_RULES[payload.kind].group(payload.ref));
  await env.show(noticeOf(payload, before, env.text[state.locale]));
  const badge = state.badge + 1;
  await env.store.write({ ...state, badge });
  await env.badge(badge);
}

export interface ClickEnv {
  focus(hash: string): Promise<boolean>;
  open(url: string): Promise<unknown>;
}

export async function onClick(env: ClickEnv, data: unknown): Promise<void> {
  const hash = typeof (data as { hash?: unknown } | null)?.hash === 'string' ? (data as { hash: string }).hash : '';
  if (!(await env.focus(hash))) await env.open(`/#${hash}`);
}

/** 앱이 보이게 되면 배지를 비운다(NOTI-003 2). 같은 칸에 언어도 남겨 서비스 워커가 따른다. */
export async function seen(store: NoticeStore, locale: NoticeLocale, badge: (n: number) => Promise<void>) {
  const state = await store.read();
  if (state.badge === 0 && state.locale === locale) return;
  await store.write({ badge: 0, locale });
  await badge(0);
}
