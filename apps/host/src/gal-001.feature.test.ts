import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { silentWav } from '@bitten/comfy';
import type { MemberShelfAct } from '@bitten/contracts';
import sharp from 'sharp';
import { expect } from 'vitest';
import type { HttpError } from './errors.ts';
import { mediaFields } from './media.ts';
import { type MemberShelf, shelfAct, shelfDto, shelfExpire } from './member-shelf.ts';
import { createRenditions } from './renditions.ts';

// GAL-001 6 사례의 정본은 features/GAL-001.feature.
const feature = await loadFeature('apps/host/features/GAL-001.feature');
const list = (s: string) => (s ? s.split(',') : []);
const DAY = 86_400_000;

const HEADS: Record<string, Uint8Array> = {
  'WAV 0.5초': silentWav(0.5),
  OggS: new TextEncoder().encode('OggS\0\0\0\0'),
  모름: Uint8Array.from([1, 2, 3]),
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('gal_001_media_kind 결과 종류는 확장자가 아니라 머리 바이트로 정한다', ({ Given, Then }, ex) => {
    let got: ReturnType<typeof mediaFields> = { width: 0, height: 0 };
    Given('결과 바이트 머리가 "<머리>"다', () => {
      got = mediaFields(HEADS[ex.머리] ?? new Uint8Array());
    });
    Then('자산 종류는 "<종류>"이고 길이는 "<길이>"다', () => {
      expect(got.mime ?? '그림').toBe(ex.종류);
      expect(got.duration ?? '없음').toBe(ex.길이 === '없음' ? '없음' : Number(ex.길이));
    });
  });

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

  Scenario('gal_001_view_rendition 뷰어 판은 원본 해상도 그대로 원본보다 훨씬 가볍다', ({ Given, When, Then }) => {
    let png: Uint8Array = new Uint8Array();
    let view: Uint8Array = new Uint8Array();
    Given('1024×1024 PNG 결과가 있다', async () => {
      // 사진처럼 결이 있는 그림(단색은 PNG도 작아 비교가 안 된다)
      const noise = { type: 'gaussian' as const, mean: 128, sigma: 24 };
      png = new Uint8Array(
        await sharp({ create: { width: 1024, height: 1024, channels: 3 as const, noise, background: '#000' } })
          .png()
          .toBuffer(),
      );
    });
    When('뷰어 판을 만들면', async () => {
      view = (await createRenditions().view.render(async () => png, '"x-view"')).bytes;
    });
    Then('폭은 1024 그대로이고 바이트는 원본의 절반 이하다', async () => {
      expect((await sharp(view).metadata()).width).toBe(1024);
      expect(view.length).toBeLessThan(png.length / 2);
    });
  });
});
