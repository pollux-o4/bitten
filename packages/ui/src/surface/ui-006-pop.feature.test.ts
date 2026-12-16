import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { dropSpot, popoverSpot, sideOf } from '../measure/popover-spot';

// ui_006_popover — 사례의 정본은 apps/web/features/UI-006-pop.feature.
const feature = await loadFeature('apps/web/features/UI-006-pop.feature');
const view = { width: 1200, height: 800 };

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let anchor = { top: 0, bottom: 0, left: 0, right: 0, width: 0 };
  const at = (top: number, bottom: number) => {
    anchor = { ...anchor, top, bottom };
  };

  ScenarioOutline('칸 아래 공간이 넉넉하면 아래로, 모자라고 위가 더 넓으면 위로 뜬다', ({ Given, When, Then }, v) => {
    let side = sideOf(anchor, 0, 0);
    Given('높이 800 화면에서 위 <위>, 아래 <아래>인 칸', () => at(Number(v.위), Number(v.아래)));
    When('높이 300 층의 자리를 고르면', () => {
      side = sideOf(anchor, 300, view.height);
    });
    Then('층은 "<방향>"으로 뜨고 화면 안쪽에 머문다', () => {
      expect(side.up).toBe(v.방향 === '위');
      expect(side.offset + Math.min(300, side.max)).toBeLessThanOrEqual(view.height - 16);
    });
  });

  Scenario('선택 목록은 칸과 같은 폭으로 칸에 붙는다', ({ Given, When, Then }) => {
    let s = {} as ReturnType<typeof dropSpot>;
    Given('높이 800 화면에서 위 100, 아래 140인 칸', () => at(100, 140));
    When('폭 400 칸의 선택 목록 자리를 고르면', () => {
      s = dropSpot({ ...anchor, left: 24, width: 400 }, 360, view);
    });
    Then('목록은 칸 왼쪽에서 칸 폭 그대로, 칸 바로 아래에서 시작한다', () => {
      expect(s).toMatchObject({ '--left': '24px', '--width': '400px', '--top': '148px', '--bottom': 'auto' });
    });
  });

  Scenario('버튼에서 뜨는 시트는 왼쪽 버튼이어도 화면 밖으로 나가지 않는다', ({ Given, When, Then }) => {
    let s = {} as ReturnType<typeof popoverSpot>;
    Given('폭 1200 화면 왼쪽 끝의 버튼', () => {
      anchor = { top: 100, bottom: 140, left: 20, right: 60, width: 40 };
    });
    When('폭 420 시트의 자리를 고르면', () => {
      s = popoverSpot(anchor, { width: 420, height: 300 }, view);
    });
    Then('시트 오른쪽 여백은 화면 안에 들어오는 값이다', () => expect(s['--right']).toBe('764px'));
  });
});
