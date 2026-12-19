import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it } from 'vitest';
import {
  HOST_BOOK_KEY,
  HOST_BOOK_MAX,
  type HostEntry,
  hostStartUrl,
  hostStatus,
  loadHostBook,
  normalizeHostUrl,
  removeHost,
  renameHost,
  saveHostBook,
  switchTarget,
  upsertHost,
} from './lib/host-book.ts';

const feature = await loadFeature('apps/web/features/HOST-008.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('참여자로 들어간 방이 목록에 쌓이고 같은 주소는 하나로 고쳐진다', ({ Given, When, Then }) => {
    let list: HostEntry[] = [];
    Given('내 방 항목이 있는 목록이 있다', () => {
      list = upsertHost([], { url: 'http://127.0.0.1:7860/', label: '내 방', role: 'owner' }, 1_000);
    });
    When('초대받은 방에 참여자로 연결하고 다시 내 방에 연결하면', () => {
      list = upsertHost(
        list,
        { url: 'https://relay.example/r/friend/#k=abc', label: '민지 방', role: 'member' },
        2_000,
      );
      list = upsertHost(list, { url: 'http://127.0.0.1:7860', label: '내 방', role: 'owner' }, 3_000);
    });
    Then('목록에는 내 방과 초대받은 방 두 개만 있고 내 방의 마지막 본 시각이 고쳐진다', () => {
      expect(list).toHaveLength(2);
      expect(list[0]).toMatchObject({ url: 'http://127.0.0.1:7860', label: '내 방', role: 'owner', lastSeen: 3_000 });
      expect(list[1]).toMatchObject({
        url: 'https://relay.example/r/friend',
        label: '민지 방',
        role: 'member',
        lastSeen: 2_000,
      });
    });
  });

  Scenario('오래 못 본 방은 회색으로 보인다', ({ Given, When, Then }) => {
    let entry: HostEntry;
    let status = '';
    Given('마지막 본 시각이 오래된 초대받은 방 항목이 있다', () => {
      entry = {
        url: 'https://relay.example/r/friend',
        label: '민지 방',
        role: 'member',
        lastSeen: 1_000,
      };
    });
    When('상태를 보면', () => {
      status = hostStatus(entry, 1_000 + 10 * 60_000);
    });
    Then('회색으로 보인다', () => {
      expect(status).toBe('seen');
    });
  });

  Scenario('초대받은 방을 고르면 그 주소로 이동한다', ({ Given, When, Then }) => {
    let list: HostEntry[] = [];
    let navigated = '';
    Given('내 방과 초대받은 방이 목록에 있다', () => {
      list = [
        { url: 'http://127.0.0.1:7860', label: '내 방', role: 'owner', lastSeen: 2_000 },
        { url: 'https://relay.example/r/friend', label: '민지 방', role: 'member', lastSeen: 1_000 },
      ];
    });
    When('초대받은 방을 고르면', () => {
      navigated = switchTarget(list[1]?.url ?? '', 'http://127.0.0.1:7860/') ?? '';
    });
    Then('초대받은 방 주소로 이동한다', () => {
      expect(navigated).toBe('https://relay.example/r/friend');
      expect(switchTarget(list[0]?.url ?? '', 'http://127.0.0.1:7860/#home')).toBeUndefined(); // 지금 방은 이동 없음
    });
  });
});

describe('HOST-008 host-book 단위', () => {
  it('host_008_normalize_and_cap: 끝 슬래시·# 조각 제거, 최대 20개 유지', () => {
    expect(normalizeHostUrl('https://relay.example/r/abc///#join')).toBe('https://relay.example/r/abc');
    let list: HostEntry[] = [];
    for (let i = 0; i < 25; i++) {
      list = upsertHost(list, { url: `https://h/${i}`, label: `h${i}`, role: 'owner' }, i * 1000);
    }
    expect(list).toHaveLength(HOST_BOOK_MAX);
    expect(list[0]?.url).toBe('https://h/24');
    expect(list.at(-1)?.url).toBe('https://h/5');
  });

  it('host_008_status_and_edit: live·seen 판정, 이름 바꾸기, 현재 방 지우기 방지', () => {
    expect(hostStatus({ lastSeen: 10_000 }, 10_000 + 60_000)).toBe('live');
    const list: HostEntry[] = [
      { url: 'http://127.0.0.1:7860', label: '내 방', role: 'owner', lastSeen: 2_000 },
      { url: 'https://relay.example/r/friend', label: '민지 방', role: 'member', lastSeen: 1_000 },
    ];
    expect(renameHost(list, 'http://127.0.0.1:7860/', '작업실 방')[0]?.label).toBe('작업실 방');
    expect(removeHost(list, 'http://127.0.0.1:7860', 'http://127.0.0.1:7860/')).toHaveLength(2);
    expect(removeHost(list, 'https://relay.example/r/friend', 'http://127.0.0.1:7860')).toHaveLength(1);
  });

  it('host_008_storage_validation: 저장·불러오기, 예전 kind·endsAt 무시, 깨진 값 빈 목록 복구', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, val: string) => void mem.set(k, val),
    };
    const list: HostEntry[] = [{ url: 'http://127.0.0.1:7860', label: '내 방', role: 'owner', lastSeen: 1 }];
    saveHostBook(list, storage);
    expect(loadHostBook(storage)).toEqual(list);
    mem.set(
      HOST_BOOK_KEY,
      JSON.stringify([
        {
          url: 'https://relay.example/r/old',
          label: '예전 방',
          role: 'member',
          kind: 'colab',
          endsAt: 9_000,
          lastSeen: 2,
        },
      ]),
    );
    expect(loadHostBook(storage)).toEqual([
      { url: 'https://relay.example/r/old', label: '예전 방', role: 'member', lastSeen: 2 },
    ]);
    mem.set(HOST_BOOK_KEY, '{broken json');
    expect(loadHostBook(storage)).toEqual([]);
    mem.set(HOST_BOOK_KEY, JSON.stringify([{ bad: true }]));
    expect(loadHostBook(storage)).toEqual([]);
  });
});

describe('host_008_start_url', () => {
  it('host_008_start_url 중계 방은 방 주소까지, 그 밖은 출처만 남기고 키 조각은 뺀다', () => {
    expect(hostStartUrl('https://relay.example/r/abc/gallery#pair/x&k=y')).toBe('https://relay.example/r/abc');
    expect(hostStartUrl('https://pc.tail.ts.net/settings?x=1')).toBe('https://pc.tail.ts.net');
  });
});
