import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { ref } from 'vue';
import { createGuide, guideFits } from './lib/install/guide';
import { busyIn, createUpdateNotice } from './lib/install/update-notice';
import { memberSettings } from './lib/member-settings';
import { searchItems } from './lib/settings-pages';
import { createSearch } from './lib/settings-search';

// UI-002 사례의 정본은 features/UI-002.feature.
const feature = await loadFeature('apps/web/features/UI-002.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  // 찾기 사례: 방장은 엔진 2대 연결된 화면, 참여자는 패스키를 쓰는 기기.
  let find: (q: string) => string[] = () => [];
  let hits: string[] = [];
  const host = () => {
    find = createSearch(searchItems(false, { engine: '2대 연결됨' }));
  };
  const member = () => {
    find = createSearch(memberSettings(true));
  };
  const ask = (q: string) => {
    hits = find(q);
  };
  const first = (id: string) => expect(hits[0]).toBe(id);

  ScenarioOutline('설정 항목은 제목·현재 값·관련어로 찾는다', ({ Given, When, Then }, v) => {
    Given('방장 설정 목록', host);
    When('"<검색어>"로 찾으면', () => ask(v.검색어));
    Then('첫 결과는 "<항목>"이다', () => first(v.항목));
  });
  Scenario('제목이 맞는 항목이 관련어만 맞는 항목보다 앞선다', ({ Given, When, Then }) => {
    Given('방장 설정 목록', host);
    When('"엔진"으로 찾으면', () => ask('엔진'));
    Then('첫 결과는 "engine"이다', () => first('engine'));
  });
  Scenario('맞는 항목이 없으면 결과가 비어 있다', ({ Given, When, Then }) => {
    Given('방장 설정 목록', host);
    When('"없는말xyz"로 찾으면', () => ask('없는말xyz'));
    Then('결과가 없다', () => expect(hits).toEqual([]));
  });
  Scenario('참여자 설정도 같은 방법으로 찾는다', ({ Given, When, Then }) => {
    Given('참여자 설정 목록', member);
    When('"로그아웃"으로 찾으면', () => ask('로그아웃'));
    Then('첫 결과는 "signout"이다', () => first('signout'));
  });

  Scenario('개발용 앱에서 상단 안내를 끄고 다시 켠다', ({ Given, When, Then }) => {
    const guide = createGuide({ auto: ref(true), rest: ref(''), onDismiss: () => {} });
    Given('상단 설치 안내가 떠 있다', () => expect(guide.shown.value).toBe(true));
    When('개발용 패널에서 안내를 끄면', () => {
      guide.muted.value = true;
    });
    Then('안내는 사라지고 다시 켜면 또 뜬다', () => {
      expect(guide.shown.value).toBe(false);
      guide.muted.value = false;
      expect(guide.shown.value).toBe(true);
    });
  });

  ScenarioOutline('설치 안내는 둘러보는 화면에만 뜨고 작업 화면 머리는 가리지 않는다', ({ Given, Then }, v) => {
    let view = '';
    Given('지금 화면이 "<화면>"이다', () => {
      view = v.화면;
    });
    Then('설치 안내 자리 여부는 "<뜸>"이다', () => {
      expect(guideFits(view)).toBe(v.뜸 === '예');
    });
  });

  const notice = (busy: boolean) => {
    const state = { busy };
    return { state, n: createUpdateNotice({ ready: ref(true), busy: () => state.busy }) };
  };
  Scenario('새 버전 알림은 바쁜 동안 기다렸다가 손을 떼면 한 번 뜬다', ({ Given, When, Then }) => {
    const { state, n } = notice(true);
    Given('새 버전이 준비됐고 사용자가 글을 쓰는 중이다', () => n.look());
    Then('새 버전 알림은 아직 뜨지 않는다', () => expect(n.shown.value).toBe(false));
    When('사용자가 손을 떼면', () => {
      state.busy = false;
      n.look();
    });
    Then('새 버전 알림이 뜨고 다시 글을 써도 그대로 있다', () => {
      state.busy = true;
      n.look();
      expect(n.shown.value).toBe(true);
    });
  });
  Scenario('새 버전 알림을 나중에로 닫으면 이 화면에서는 다시 뜨지 않는다', ({ Given, When, Then }) => {
    const { n } = notice(false);
    Given('새 버전 알림이 떠 있다', () => expect(n.shown.value).toBe(true));
    When('나중에를 누르면', n.dismiss);
    Then('새 버전 알림은 다시 뜨지 않는다', () => {
      n.look();
      expect(n.shown.value).toBe(false);
    });
  });
  const focused = (tag: string) => ({ matches: (sel: string) => sel.split(', ')[0] === tag });
  const SCREENS: Record<string, Parameters<typeof busyIn>[0]> = {
    '입력 칸에 손': {
      activeElement: focused('input:not([type=checkbox]):not([type=radio]):not([type=range])') as Element,
      querySelector: () => null,
    },
    '열린 창': { activeElement: null, querySelector: () => ({}) as Element },
    '체크 칸에 손': { activeElement: focused('checkbox') as Element, querySelector: () => null },
    '아무것도 없음': { activeElement: null, querySelector: () => null },
  };
  ScenarioOutline('쓰는 중이거나 창이 열려 있으면 바쁘다', ({ Given, Then }, v) => {
    let screen: Parameters<typeof busyIn>[0] = { activeElement: null, querySelector: () => null };
    Given('화면에 "<상태>"가 있다', () => {
      screen = SCREENS[v.상태] ?? screen;
    });
    Then('바쁨 여부는 "<바쁨>"이다', () => expect(busyIn(screen)).toBe(v.바쁨 === '예'));
  });
});
