import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { PushSubscriptionDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { createNotify } from './lib/notify';
import { type NotifyEnv, REST_MS, stateOf } from './lib/notify/permission';
import type { PushApi, PushDevice } from './lib/notify/push';
import { stateRow } from './lib/notify/rows';

// NOTI-002 기기 쪽: 상태 판정, 진입 지점마다 한 번, 「나중에」 7일, 거부 후 묻지 않음, 종류 저장.
const feature = await loadFeature('apps/web/features/NOTI-002.feature');

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

function rig(permission: NotificationPermission = 'default') {
  const calls = { request: 0, saved: [] as PushSubscriptionDto[] };
  let perm = permission;
  let sub = false;
  const device: PushDevice = {
    env: async (subscribed) => ({ push: true, ios: false, standalone: false, permission: perm, subscribed }),
    request: async () => {
      calls.request += 1;
      perm = 'granted';
      return perm;
    },
    subscribe: async () => {
      sub = true;
      return { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'BB', auth: 'AA' } };
    },
    hasSubscription: async () => sub,
    unsubscribe: async () => {
      sub = false;
    },
  };
  const api: PushApi = {
    key: async () => ({ key: 'BKEY' }),
    save: async (dto) => {
      calls.saved.push(dto);
      return { id: 'sub-1', kinds: dto.kinds };
    },
    remove: async () => {},
  };
  let now = 1_000;
  const n = createNotify({ device, api, storage: memory(), now: () => now });
  return {
    n,
    calls,
    later: (ms: number) => {
      now += ms;
    },
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('noti_002_state_from_device', ({ Given, When, Then }) => {
    const base: NotifyEnv = { push: true, ios: false, standalone: false, permission: 'default', subscribed: false };
    let got: string[] = [];
    Given('기기 조건이 여러 가지다', () => {});
    When('알림 상태를 판정하면', () => {
      got = [
        stateOf({ ...base, push: false }),
        stateOf({ ...base, ios: true }),
        stateOf({ ...base, permission: 'denied' }),
        stateOf({ ...base, permission: 'granted', subscribed: true }),
        stateOf(base),
        stateOf({ ...base, permission: 'granted' }),
      ];
    });
    Then(
      '푸시 없음은 unsupported, 홈 화면 앱이 아닌 iOS는 needs-install, 거부는 denied, 허용과 구독이면 on, 그 밖은 off다',
      () => expect(got).toEqual(['unsupported', 'needs-install', 'denied', 'on', 'off', 'off']),
    );
  });

  Scenario('noti_002_ask_once_per_entry', ({ Given, When, Then }) => {
    const r = rig();
    let first = false;
    Given('알림이 꺼져 있고 아직 묻지 않았다', async () => expect(await r.n.refresh()).toBe('off'));
    When('생성 버튼을 누른 뒤 질문에 「알림 받기」를 누르면', async () => {
      first = await r.n.ask('generate');
      await r.n.accept();
    });
    Then('브라우저 권한 창이 그 손짓 안에서 한 번 열리고 생성 지점에서는 다시 묻지 않는다', async () => {
      expect([first, r.calls.request, r.n.state.value]).toEqual([true, 1, 'on']);
      await r.n.disable();
      expect(await r.n.ask('generate')).toBe(false);
    });
  });

  Scenario('noti_002_later_rests', ({ Given, When, Then }) => {
    const r = rig();
    Given('알림이 꺼져 있고 피드에 처음 들어왔다', async () => expect(await r.n.ask('feed')).toBe(true));
    When('질문에 「나중에」를 누르면', () => r.n.later());
    Then('7일 동안 어느 지점에서도 묻지 않고 7일 뒤 다른 지점에서는 묻는다', async () => {
      expect(await r.n.ask('generate')).toBe(false);
      r.later(REST_MS);
      expect([await r.n.ask('feed'), await r.n.ask('generate'), r.calls.request]).toEqual([false, true, 0]);
    });
  });

  Scenario('noti_002_denied_never_asks', ({ Given, When, Then }) => {
    const r = rig('denied');
    let asked: boolean[] = [];
    Given('브라우저 권한이 거부돼 있다', () => {});
    When('생성·피드·초대 지점에 들어가면', async () => {
      asked = [await r.n.ask('generate'), await r.n.ask('feed'), await r.n.ask('invite')];
    });
    Then('앱 안 질문을 띄우지 않고 설정은 해제 방법을 보여 준다', () => {
      expect(asked).toEqual([false, false, false]);
      expect(r.n.state.value).toBe('denied');
      const rows = (['ios', 'phone', 'desktop'] as const).map((d) => stateRow('denied', d));
      expect(rows.map((x) => x.act)).toEqual(['recheck', 'recheck', 'recheck']);
      expect(new Set(rows.map((x) => x.note)).size).toBe(3);
      expect(stateRow('needs-install', 'ios').act).toBe('install');
      expect(stateRow('unsupported', 'desktop').act).toBe('none');
      expect(stateRow('off', 'phone').act).toBe('toggle');
    });
  });

  Scenario('noti_002_kinds_saved', ({ Given, When, Then }) => {
    const r = rig('granted');
    Given('알림이 켜져 있다', async () => {
      await r.n.enable();
      expect(r.n.state.value).toBe('on');
    });
    When('설정에서 좋아요를 끄면', () => r.n.setKind('like', false));
    Then('같은 구독을 좋아요 뺀 종류로 다시 등록한다', () => {
      const last = r.calls.saved.at(-1);
      expect(last?.endpoint).toBe(r.calls.saved[0]?.endpoint);
      expect(last?.kinds).toEqual(['job.done', 'job.failed', 'comment', 'message']);
    });
  });
});
