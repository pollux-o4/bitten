import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { MemberShelfAct } from '@bitten/contracts';
import { expect } from 'vitest';
import type { HttpError } from './errors.ts';
import { type MemberShelf, shelfAct, shelfDto, shelfExpire } from './member-shelf.ts';

// GAL-001 6 사례의 정본은 features/GAL-001.feature.
const feature = await loadFeature('apps/host/features/GAL-001.feature');
const list = (s: string) => (s ? s.split(',') : []);
const DAY = 86_400_000;

describeFeature(feature, ({ Scenario }) => {
  let mine = new Set<string>();
  let shelf: MemberShelf = {};
  let purge: string[] = [];
  let error: unknown;
  let now = 0;
  const given = (ids: string) => {
    mine = new Set(list(ids));
    shelf = {};
    purge = [];
    error = undefined;
    now = 1_000;
  };
  const act = (ids: string, a: string) => {
    try {
      ({ shelf, purge } = shelfAct(shelf, { act: a as MemberShelfAct, ids: list(ids) }, (id) => mine.has(id), now));
    } catch (e) {
      error = e;
    }
  };
  const trashIds = () =>
    shelfDto(shelf)
      .trash.map((t) => t.id)
      .sort()
      .join();

  Scenario('gal_001_shelf_owned 남의 결과가 하나라도 섞이면 아무것도 바꾸지 않는다', ({ Given, When, Then }) => {
    Given('참여자 결과 "a,b"', () => given('a,b'));
    When('"a,x"를 "favorite"하면', () => act('a,x', 'favorite'));
    Then('404이고 즐겨찾기는 ""다', () => {
      expect((error as HttpError).status).toBe(404);
      expect(shelfDto(shelf).favorites).toEqual([]);
    });
  });

  Scenario('gal_001_shelf_cycle 즐겨찾기·휴지통·복구는 정리 상태만 바꾼다', ({ Given, When, And, Then }) => {
    Given('참여자 결과 "a,b"', () => given('a,b'));
    When('"a,b"를 "favorite"하면', () => act('a,b', 'favorite'));
    And('"a"를 "trash"하면', () => act('a', 'trash'));
    Then('즐겨찾기는 "a,b"이고 휴지통은 "a"다', () => {
      expect(shelfDto(shelf).favorites.sort().join()).toBe('a,b');
      expect(trashIds()).toBe('a');
    });
    When('"a"를 "restore"하면', () => act('a', 'restore'));
    Then('즐겨찾기는 "a,b"이고 휴지통은 ""다', () => {
      expect(shelfDto(shelf).favorites.sort().join()).toBe('a,b');
      expect(trashIds()).toBe('');
      expect(purge).toEqual([]);
    });
  });

  Scenario(
    'gal_001_shelf_purge 영구 삭제는 휴지통 항목만 지우고 30일 지난 것은 읽을 때 지운다',
    ({ Given, When, And, Then }) => {
      Given('참여자 결과 "a,b,c"', () => given('a,b,c'));
      When('"a,b"를 "trash"하면', () => act('a,b', 'trash'));
      And('"a,c"를 "purge"하면', () => act('a,c', 'purge'));
      Then('지울 봉인본은 "a"이고 휴지통은 "b"다', () => {
        expect(purge).toEqual(['a']);
        expect(trashIds()).toBe('b');
      });
      When('31일 뒤 정리 상태를 읽으면', () => {
        ({ shelf, purge } = shelfExpire(shelf, now + 31 * DAY));
      });
      Then('지울 봉인본은 "b"이고 휴지통은 ""다', () => {
        expect(purge).toEqual(['b']);
        expect(trashIds()).toBe('');
      });
    },
  );
});
