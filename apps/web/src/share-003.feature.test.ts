import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type Role, sectionsOf, TABS, type Tab, tabsOf } from './lib/surfaces';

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
});
