import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, apiPath, type LinkDto, type UsageUserDto } from '@bitten/contracts';
import { afterAll, expect, vi } from 'vitest';
import { linkState, loadLinkedResources, roomUserLabel } from './lib/store/links';

const feature = await loadFeature('apps/web/features/HOST-007-rooms.feature');

const ACTIVE_LINK: LinkDto = {
  id: 'l-narae',
  name: '나래 방',
  fingerprint: 'a'.repeat(43),
  safetyNumber: '123456789012345678901234567890',
  status: 'active',
  createdAt: 1_700_000_000_000,
  quota: { maxRuns: 20, per: 'day', maxQueued: 2 },
  runs: 1,
  gpuMin: 2,
  published: [],
  membersMayUse: false,
  reachable: true,
};

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterAll(() => {
  vi.restoreAllMocks();
  linkState.links = [];
  linkState.resources = [];
});

describeFeature(feature, ({ Scenario }) => {
  Scenario('연결된 방 GPU가 내 엔진 목록 아래 방 이름과 함께 GPU·VRAM·대기로 보인다', ({ Given, When, Then }) => {
    Given('활성 연결 "나래 방"의 자원 응답', () => {
      linkState.resources = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.endsWith(API.shareLinks)) return jsonRes([ACTIVE_LINK]);
          if (url.endsWith(apiPath(API.shareLinkResources, { id: ACTIVE_LINK.id }))) {
            return jsonRes([{ gpu: 'Tesla T4', vram: { used: 4, total: 15 }, state: 'up', queue: 1 }]);
          }
          return jsonRes([]);
        }),
      );
    });

    When('자원 화면을 열면', async () => {
      await loadLinkedResources();
    });

    Then('내 엔진 목록 아래 "나래 방" 이름과 GPU·VRAM·대기가 보이고 주소는 없다', () => {
      expect(linkState.resources).toHaveLength(1);
      const r = linkState.resources[0];
      expect(r?.linkName).toBe('나래 방');
      expect(r?.gpu).toBe('Tesla T4');
      expect(r?.vram).toEqual({ used: 4, total: 15 });
      expect(r?.queue).toBe(1);
      expect(r && 'url' in r).toBe(false);
    });
  });

  Scenario('사용량 사람별 표에서 room 줄은 방 이름 옆에 연결된 방 표지가 붙는다', ({ Given, When, Then }) => {
    let user: UsageUserDto;
    let label = '';

    Given('사용량에 kind room인 "나래 방" 줄', () => {
      user = { id: 'l-narae', name: '나래 방', kind: 'room', runs: 3, gpuSec: 90, running: 0 };
    });

    When('사람별 사용량 표를 보면', () => {
      label = roomUserLabel(user);
    });

    Then('"나래 방" 옆에 "연결된 방" 표지가 보인다', () => {
      expect(label).toContain('나래 방');
      expect(label).toContain('연결된 방');
    });
  });
});
