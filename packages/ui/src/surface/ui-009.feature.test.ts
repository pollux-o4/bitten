import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type NavItem, navMode, stepItem, toggleSide } from './nav';
import { placeTip } from './tooltip';

// UI-009 사례의 정본은 apps/web/features/UI-009.feature. 화면 기하(아이콘이 제자리)는 e2e ui_009_e2e_side_rail.
const feature = await loadFeature('apps/web/features/UI-009.feature');
const yes = (s: string | undefined) => s === '예';

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('ui_009_nav_mode 화면 폭과 접힘이 배치를 정한다', ({ Given, Then }, ex) => {
    let at = { wide: false, collapsed: false };
    Given('넓은 화면 {string}, 접힘 {string}이다', () => {
      at = { wide: yes(ex['넓음']), collapsed: yes(ex['접힘']) };
    });
    Then('배치는 {string}이다', () => {
      expect(navMode(at.wide, at.collapsed)).toBe(ex['배치']);
    });
  });

  Scenario('ui_009_nav_step 방향키 이동은 끝에서 처음으로 돈다', ({ Given, When, Then }) => {
    const items: NavItem[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id, icon: 'home' }));
    let to: ReturnType<typeof stepItem>;
    Given('항목 4개 중 마지막 항목이 지금 화면이다', () => {});
    When('아래 방향키를 누르면', () => {
      to = stepItem(items, 'd', 1);
    });
    Then('첫 항목으로 간다', () => {
      expect(to).toEqual({ item: items[0], index: 0 });
    });
  });

  Scenario('ui_009_peek 접은 직후엔 마크가 펼치기 단추로 바뀌지 않는다', ({ Given, When, Then, And }) => {
    let s = { collapsed: false, peek: true };
    Given('펼친 사이드바', () => {});
    When('접기를 누르면', () => {
      s = toggleSide(s.collapsed);
    });
    Then('레일이 되고 마크 자리 바꾸기는 꺼진다', () => {
      expect(s).toEqual({ collapsed: true, peek: false });
    });
    And('다시 펼치면', () => {
      s = toggleSide(s.collapsed);
    });
    And('펼침이 되고 바꾸기는 켜진다', () => {
      expect(s).toEqual({ collapsed: false, peek: true });
    });
  });

  ScenarioOutline(
    'ui_009_tip_side 레일 도움말은 아이콘 옆에, 자리가 없으면 반대쪽에 뜬다',
    ({ Given, When, Then }, ex) => {
      const anchor = { top: 100, left: 0, width: 44, height: 44 };
      let place: ReturnType<typeof placeTip>;
      Given('화면 폭 1000의 x {string}에 있는 44px 아이콘', () => {
        anchor.left = Number(ex['앵커x']);
      });
      When('폭 120 풍선을 옆에 띄우면', () => {
        place = placeTip(anchor, { width: 120, height: 28 }, { width: 1000, height: 800 }, 'end', 8);
      });
      Then('풍선은 아이콘의 {string}에 세로 가운데로 뜬다', () => {
        const right = ex['쪽'] === '오른쪽';
        expect(place.left).toBe(right ? anchor.left + 44 + 8 : anchor.left - 8 - 120);
        expect(place.top + 14).toBe(anchor.top + 22);
      });
    },
  );
});
