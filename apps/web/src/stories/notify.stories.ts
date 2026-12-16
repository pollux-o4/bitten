import type { NotifyKind } from '@bitten/contracts';
import { BBentoGrid } from '@bitten/ui';
import { createNotify, type Notify } from '../lib/notify';
import { setNotify } from '../lib/notify/app';
import type { NotifyEnv } from '../lib/notify/permission';
import type { PushDevice } from '../lib/notify/push';
import NotifyAsk from '../views/NotifyAsk.vue';
import NotifySettings from '../views/settings/NotifySettings.vue';

// NOTI-002: 알림 질문 카드와 설정 칸의 상태별 모습. 가짜 기기·호스트(GPU·권한 창 없음).
type Case = Partial<NotifyEnv> & { kinds?: NotifyKind[] };
function fake(c: Case): Notify {
  const env: NotifyEnv = { push: true, ios: false, standalone: true, permission: 'default', subscribed: false, ...c };
  const device: PushDevice = {
    env: async () => env,
    request: async () => env.permission,
    subscribe: async () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }),
    hasSubscription: async () => env.subscribed,
    unsubscribe: async () => {},
  };
  const store = new Map<string, string>();
  if (c.kinds) store.set('bitten-notify-kinds', c.kinds.join(','));
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const api = { key: async () => ({ key: 'k' }), save: async () => ({ id: 's', kinds: [] }), remove: async () => {} };
  return setNotify(createNotify({ device, api, storage, now: Date.now }));
}

export default {
  title: 'App/공통/설치/푸시 알림',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'NOTI-002' },
};

const settings = (c: Case) => ({
  loaders: [async () => void (await fake(c).refresh())],
  render: () => ({
    components: { BBentoGrid, NotifySettings },
    template: '<BBentoGrid style="max-width:720px"><NotifySettings /></BBentoGrid>',
  }),
});
export const On = {
  name: '설정 · 켜짐',
  ...settings({ permission: 'granted', subscribed: true, kinds: ['job.done', 'job.failed', 'message'] }),
};
export const Off = { name: '설정 · 꺼짐', ...settings({}) };
export const Denied = { name: '설정 · 거부됨', ...settings({ permission: 'denied' }) };
export const NeedsInstall = { name: '설정 · 홈 화면 필요(iOS)', ...settings({ ios: true, standalone: false }) };

export const Ask = {
  name: '질문 카드 · 생성',
  parameters: { layout: 'fullscreen' },
  loaders: [async () => void (await fake({}).ask('generate'))],
  render: () => ({ components: { NotifyAsk }, template: '<div style="height:100vh"><NotifyAsk /></div>' }),
};
