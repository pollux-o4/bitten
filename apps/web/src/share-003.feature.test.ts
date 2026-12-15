import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { homeLayout, sharePictures } from './lib/home-layout';
import { memberSettings } from './lib/member-settings';
import { navOf, type Role, sectionsOf, TABS, type Tab, tabsOf } from './lib/surfaces';

// SHARE-003 역할별 화면 조립 정본은 features/SHARE-003.feature, 표 정본은 lib/surfaces.ts.
const feature = await loadFeature('apps/web/features/SHARE-003.feature');
const show = (role: Role, tab: Tab) =>
  sectionsOf(role, tab)
    .map((s) => `${s.section}:${s.access}`)
    .join(',');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got = '';

  ScenarioOutline('역할마다 보이는 탭이 정해진다', ({ When, Then }, ex) => {
    When('"<역할>"의 탭을 고르면', () => {
      got = tabsOf(ex.역할 as Role).join(',');
    });
    Then('탭은 "<탭>"이다', () => expect(got).toBe(ex.탭));
  });

  ScenarioOutline('탭 안의 칸과 손대는 정도', ({ When, Then }, ex) => {
    When('"<역할>"의 "<탭>" 칸을 고르면', () => {
      got = show(ex.역할 as Role, ex.탭 as Tab);
    });
    Then('칸은 "<칸>"이다', () => expect(got).toBe(ex.칸));
  });

  Scenario('참가자는 방 자원을 고칠 수 없다', ({ When, Then }) => {
    When('참가자의 모든 칸을 보면', () => {
      got = TABS.map((t) => show('member', t)).join(',');
    });
    Then('{string} 칸 중 {string}는 없다', (_, sec: string, acc: string) => expect(got).not.toContain(`${sec}:${acc}`));
  });

  ScenarioOutline('홈 골조는 역할·그림 유무와 무관하고 연결 안내만 방장 몫이다', ({ When, Then }, ex) => {
    When('"<역할>"의 홈이 엔진 등록 <등록>개·켜짐 <켜짐>개로 열리면', () => {
      const l = homeLayout(ex.역할 as Role, { loaded: true, registered: Number(ex.등록), up: Number(ex.켜짐) });
      got = [l.connect, l.results, l.engineOff].map((b) => (b ? 'yes' : 'no')).join(',');
    });
    Then('연결 안내 "<안내>" · 결과 자리 "<결과>" · 엔진 꺼짐 "<꺼짐>"이다', () =>
      expect(got).toBe([ex.안내, ex.결과, ex.꺼짐].join(',')),
    );
  });

  ScenarioOutline('결과 자리와 「최근」은 그림을 겹치지 않게 나눈다', ({ When, Then }, ex) => {
    When('그림 "<그림>"이 있고 만드는 중 "<만드는중>"이면', () => {
      const s = sharePictures(ex.그림 ? ex.그림.split(',') : [], ex.만드는중 === 'yes');
      got = `${s.latest ?? ''}|${s.recent.join(',')}`;
    });
    Then('결과 자리는 "<결과>" · 최근은 "<최근>"이다', () => expect(got).toBe(`${ex.결과}|${ex.최근}`));
  });

  Scenario('참여자 내비게이션과 설정 칸은 방장과 구분된다', ({ When, Then }) => {
    let navIds = '';
    let settingIds: string[] = [];
    When('참여자 내비게이션과 설정 칸을 고르면', () => {
      navIds = navOf('member')
        .map((n) => n.id)
        .join(',');
      settingIds = memberSettings(true).map((s) => s.id);
    });
    Then(
      '내비게이션 탭은 {string}이고 설정 칸에 {string}이 포함된다',
      (_, expectedNav: string, expectedSettings: string) => {
        expect(navIds).toBe(expectedNav);
        for (const id of expectedSettings.split(',')) expect(settingIds).toContain(id);
      },
    );
  });
});
