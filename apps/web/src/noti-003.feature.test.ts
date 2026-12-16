import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { NotifyPayload } from '@bitten/contracts';
import { expect } from 'vitest';
import { noticeText } from '../pwa/plugin';
import { type DeviceNotice, type Notice, onClick, onPush, type SwMessage, seen } from './lib/notify/sw-core';

// NOTI-003 · NOTI-002 7·8: 서비스 워커 핵심을 가짜 창·알림 목록으로 돌린다.
const feature = await loadFeature('apps/web/features/NOTI-003.feature');

function sw(visible: boolean, badge = 0) {
  let state: DeviceNotice = { badge, locale: 'ko' };
  const shown = new Map<string, Notice>();
  const told: SwMessage[] = [];
  const badges: number[] = [];
  const store = {
    read: async () => state,
    write: async (s: DeviceNotice) => {
      state = s;
    },
  };
  const env = {
    store,
    text: noticeText(),
    visible: async () => visible,
    tell: async (m: SwMessage) => void told.push(m),
    shownCount: async (tag: string) => shown.get(tag)?.options.data.count ?? 0,
    show: async (n: Notice) => void shown.set(n.options.tag ?? '', n),
    badge: async (n: number) => void badges.push(n),
  };
  return { env, store, shown, told, badges, state: () => state };
}
const push = (kind: NotifyPayload['kind'], ref: string): NotifyPayload => ({ v: 1, kind, ref, at: 1 });

describeFeature(feature, ({ Scenario }) => {
  Scenario('noti_003_badge_counts_hidden', ({ Given, When, Then }) => {
    const s = sw(false);
    Given('앱 창이 보이지 않는다', () => {});
    When('좋아요 푸시가 같은 그림으로 두 번 오면', async () => {
      await onPush(s.env, push('like', 'p1'));
      await onPush(s.env, push('like', 'p1'));
    });
    Then('기기 알림은 한 장으로 합쳐 「2」를 말하고 배지는 2다', () => {
      expect([...s.shown.values()].map((n) => n.options.body)).toEqual(['내 그림을 좋아한 사람 2명']);
      expect([s.state().badge, s.badges.at(-1)]).toEqual([2, 2]);
    });
  });

  Scenario('noti_003_visible_toast', ({ Given, When, Then }) => {
    const s = sw(true);
    Given('앱 창이 보인다', () => {});
    When('생성 완료 푸시가 오면', async () => {
      await onPush(s.env, push('job.done', 'j1'));
      await onPush(s.env, { v: 1, kind: 'evil', ref: 'x', at: 1 });
    });
    Then('기기 알림 대신 앱에 알리고 배지는 그대로다', () => {
      expect([s.shown.size, s.state().badge, s.told.map((m) => m.type)]).toEqual([0, 0, ['bitten-notify']]);
    });
  });

  Scenario('noti_003_open_clears', ({ Given, When, Then }) => {
    const s = sw(false, 3);
    Given('배지가 3이다', () => expect(s.state().badge).toBe(3));
    When('앱이 보이게 되면', () => seen(s.store, 'en', async (n) => void s.badges.push(n)));
    Then('배지는 0이다', () => expect([s.state(), s.badges]).toEqual([{ badge: 0, locale: 'en' }, [0]]));
  });

  Scenario('noti_003_click_routes', ({ Given, When, Then }) => {
    const s = sw(false);
    const moved: string[] = [];
    Given('메시지 알림이 떠 있다', () => onPush(s.env, push('message', 'key/1')));
    When('알림을 누르면', async () => {
      const data = [...s.shown.values()][0]?.options.data;
      await onClick({ focus: async (h) => (moved.push(h), true), open: async () => moved.push('opened') }, data);
    });
    Then('열린 앱 창이 앞으로 오고 그 사람과의 대화 주소로 옮긴다', () =>
      expect(moved).toEqual(['gallery/dm/key%2F1']),
    );
  });
});
