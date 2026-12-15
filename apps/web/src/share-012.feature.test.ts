import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { ActivityDto, LikeStateDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { ref } from 'vue';
import { useActivity } from './lib/activity';
import { hostLikes } from './lib/feed';
import type { Photo } from './lib/photo-source';

// SHARE-012 1·2·5·7 기기 쪽: 좋아요 낙관적 반영과 되돌리기, 「새 활동」은 기기 로컬 시각.
const feature = await loadFeature('apps/web/features/SHARE-012.feature');

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_012_like_optimistic', ({ Given, When, Then }) => {
    const p: Photo = { id: 'c1', createdAt: 0, alt: '', likes: 3, liked: false };
    let fail: (e: Error) => void = () => {};
    const likes = hostLikes(() => ({
      like: () =>
        new Promise<LikeStateDto>((_, no) => {
          fail = no;
        }),
    }));
    let pending: Promise<void> = Promise.resolve();
    Given('좋아요 3개인 남의 그림', () => expect(likes.others(p)).toBe(3));
    When('하트를 켜면', () => {
      pending = likes.set(p, true);
    });
    Then('답이 오기 전에 4개로 보이고 나 말고 3명이다', () => {
      expect([p.likes, p.liked, likes.others(p)]).toEqual([4, true, 3]);
    });
    When('host가 실패하면', async () => {
      fail(new Error('offline'));
      await pending;
    });
    Then('하트는 꺼지고 3개로 돌아간다', () => expect([p.likes, p.liked]).toEqual([3, false]));
  });

  Scenario('share_012_activity_fresh', ({ Given, When, Then }) => {
    const DAY = 864e5;
    const seen = memory();
    const list = ref<ActivityDto[]>([]);
    const api = ref({ activity: async () => list.value });
    let act = useActivity(api, 'member', seen);
    Given('이 기기가 어제까지 활동을 봤다', () => seen.setItem('bitten-activity-seen:member', String(DAY)));
    When('어제 이전 1개와 오늘 2개가 오면', async () => {
      act = useActivity(api, 'member', seen);
      list.value = [
        { id: 'a', kind: 'like', author: 'host', item: 'c4', at: 3 * DAY },
        { id: 'b', kind: 'comment', author: 'a-지수', item: 'c4', at: 2 * DAY, text: '좋다' },
        { id: 'c', kind: 'like', author: 'a-지수', item: 'c4', at: DAY / 2 },
      ];
      await act.load();
    });
    Then('새 활동은 2개다', () => expect(act.fresh.value).toBe(2));
    When('활동을 열어 보면', () => act.markSeen());
    Then('새 활동은 0개이고 다시 열어도 0개다', async () => {
      expect(act.fresh.value).toBe(0);
      const again = useActivity(api, 'member', seen);
      await again.load();
      expect(again.fresh.value).toBe(0);
    });
  });
});
