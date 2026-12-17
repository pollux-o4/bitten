import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { storyFill, storyNext, storyTick } from '@bitten/ui';
import { expect } from 'vitest';
import { circleRing, latestByAuthor, storyLanes, useCircleSeen } from './lib/circle-seen';
import type { Photo } from './lib/photo-source';

// SHARE-015 사례의 정본은 features/SHARE-015.feature. 순서·시계는 @bitten/ui story, 봄 기록은 circle-seen.
const feature = await loadFeature('apps/web/features/SHARE-015.feature');

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const posts = (who: string, ats: number[]): Photo[] =>
  ats.map((at) => ({ id: `${who}-${at}`, createdAt: at, alt: '', author: who, by: who }));

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_015_start 다시 열면 첫 안 본 글부터, 다 봤으면 처음부터 시작한다', ({ Given, Then, When }) => {
    const store = memory();
    const seen = () => useCircleSeen('guest', store);
    let items: Photo[] = [];
    const lane = () => storyLanes([{ key: '지수' }], items, seen().seenAt)[0];
    Given(
      '지수가 올린 글 시각이 {string}이고 이 기기가 마지막으로 본 시각이 {string}이다',
      (_, ats: string, at: string) => {
        items = posts('지수', ats.split(',').map(Number));
        seen().markSeen('지수', Number(at));
      },
    );
    Then('지수 보기는 2번째 글에서 시작한다', () => expect(lane()?.start).toBe(1));
    When('마지막 글까지 본다', () => {
      for (const p of items.slice(lane()?.start ?? 0)) seen().markSeen('지수', p.createdAt);
    });
    Then('지수 링은 {string}이고 다시 열면 1번째 글에서 시작한다', (_, ring: string) => {
      const latest = latestByAuthor(items).get('지수');
      expect(circleRing({ me: false, latestAt: latest, seenAt: seen().seenAt('지수') })).toBe(ring);
      expect(lane()).toMatchObject({ start: 0, fresh: false });
    });
  });

  Scenario(
    'share_015_chain 한 사람이 끝나면 뒤쪽의 안 본 사람으로 이어지고 마지막이면 닫힌다',
    ({ Given, When, Then }) => {
      let lanes: ReturnType<typeof storyLanes> = [];
      let at: { lane: number; item: number } | null = null;
      Given('서클에 {string}가 있고 지수 보기를 연다', (_, spec: string) => {
        const store = memory();
        const seen = useCircleSeen('guest', store);
        const people = spec.split(',').map((s) => s.split(':') as [string, string]);
        const items = people.flatMap(([n]) => posts(n, [1, 2]));
        for (const [n, state] of people) if (state === '봄') seen.markSeen(n, 2);
        lanes = storyLanes(
          people.map(([key]) => ({ key })),
          items,
          seen.seenAt,
        );
        at = { lane: 0, item: lanes[0]?.start ?? 0 };
      });
      const ui = () => lanes.map((l) => ({ count: l.ids.length, fresh: l.fresh, start: l.start }));
      When('지수 마지막 글에서 다음으로 넘긴다', () => {
        at = storyNext(ui(), { lane: 0, item: 1 });
      });
      Then('도윤 보기가 열린다', () => expect(at && lanes[at.lane]?.key).toBe('도윤'));
      When('도윤 마지막 글에서 다음으로 넘긴다', () => {
        at = storyNext(ui(), { lane: 2, item: 1 });
      });
      Then('보기가 닫힌다', () => expect(at).toBeNull());
    },
  );

  Scenario('share_015_timer 그림은 정해진 시간 뒤 넘어가고 멈춘 동안은 흐르지 않는다', ({ Given, When, Then }) => {
    let clock = { elapsed: 0, duration: 5000 };
    let done = false;
    Given('그림 글 하나를 보고 있다', () => {
      clock = { elapsed: 0, duration: 5000 };
    });
    When('절반이 지나고 멈춘 채 한참 지난다', () => {
      clock = storyTick(clock, 2500, false).clock;
      clock = storyTick(clock, 60_000, true).clock;
    });
    Then('막대는 절반이다', () => expect(storyFill(0, 0, clock)).toBe(0.5));
    When('다시 이어서 나머지 시간이 지난다', () => {
      ({ clock, done } = storyTick(clock, 2500, false));
    });
    Then('다음 글로 넘어간다', () => expect(done).toBe(true));
  });
});
