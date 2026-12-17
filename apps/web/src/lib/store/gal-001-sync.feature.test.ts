import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { photoActions } from '../gallery-acts';
import type { GalleryPort } from '../gallery-port';
import { useToast } from '../toast';
import { latestWins } from './state';

const feature = await loadFeature('apps/web/features/GAL-001-sync.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('gal_001_sync_latest 늦게 도착한 낡은 목록은 새 목록을 덮지 않는다', ({ Given, When, Then }) => {
    const order = latestWins();
    let list = '';
    let first: () => boolean;
    let second: () => boolean;
    Given('목록 요청 둘이 차례로 출발함', () => {
      first = order.take();
      second = order.take();
    });
    When('나중 요청이 먼저 도착하고 앞 요청이 늦게 도착하면', () => {
      if (second()) list = 'new';
      if (first()) list = 'old';
    });
    Then('나중 요청의 목록만 반영된다', () => expect(list).toBe('new'));
  });

  Scenario('gal_001_sync_optimistic 낙관적 변경 전에 출발한 목록은 버린다', ({ Given, When, Then }) => {
    const order = latestWins();
    let list = ['a', 'b'];
    let pending: () => boolean;
    Given('목록 요청 하나가 출발함', () => {
      pending = order.take();
    });
    When('사진을 휴지통으로 옮긴 뒤 그 응답이 도착하면', () => {
      order.bump();
      list = list.filter((x) => x !== 'a');
      if (pending()) list = ['a', 'b'];
    });
    Then('옮긴 사진은 다시 나타나지 않는다', () => expect(list).toEqual(['b']));
  });

  Scenario('gal_001_sync_undo 옮기는 중에는 앞 작업의 되돌리기가 남지 않는다', ({ Given, When, Then }) => {
    let release = () => {};
    const moves: Promise<boolean>[] = [];
    const port = {
      move: (_id: string, ids: readonly string[]) =>
        ids[0] === 'a' ? Promise.resolve(true) : new Promise<boolean>((r) => (release = () => r(true))),
    } as unknown as GalleryPort;
    const acts = photoActions(port);
    const { toast } = useToast();
    Given('사진 하나를 휴지통으로 옮겨 되돌리기 알림이 떠 있음', async () => {
      await acts.move('trash', ['a']);
      expect(toast.value?.undo).toBeTypeOf('function');
    });
    When('다른 사진을 옮기는 요청이 아직 끝나지 않으면', () => {
      moves.push(acts.move('trash', ['b']));
    });
    Then('되돌리기 알림이 없다', async () => {
      expect(toast.value).toBeUndefined();
      release();
      await moves[0];
    });
  });
});
