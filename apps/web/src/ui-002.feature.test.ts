import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { ref } from 'vue';
import { createGuide } from './lib/install/guide';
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
});
