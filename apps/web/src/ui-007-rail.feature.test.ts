import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { RAIL, type RailFit, railAt, railFit, railPage, railStops } from '@bitten/ui';
import { expect } from 'vitest';

// UI-007 넘기는 카드 줄 폭 규칙의 정본은 features/UI-007-rail.feature.
const feature = await loadFeature('apps/web/features/UI-007-rail.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline(
    '다 들어가면 고르게 나눠 넘기지 않고, 넘치면 한 장씩 맞추고 다음 카드가 엿보인다',
    ({ Given, When, Then, And }, ex) => {
      const width = Number(ex.폭);
      const count = Number(ex.장수);
      let fit: RailFit;
      Given('폭 <폭>px 줄에 카드 <장수>장', () => {});
      When('카드 폭을 정하면', () => {
        fit = railFit(count, width);
      });
      Then('넘김은 "<넘김>"이고 한 화면에 <온전히>장이 온전히 보인다', () => {
        const scroll = ex.넘김;
        const per = Number(ex.온전히);
        expect(fit.scrolls).toBe(scroll === '넘김');
        expect(fit.per).toBe(per);
        const shown = per * fit.card + (per - 1) * RAIL.gap;
        expect(shown).toBeLessThanOrEqual(width);
        // 넘치면 다음 카드가 실제로 보인다(엿보기 0이 아님).
        if (fit.scrolls) expect(width - shown - RAIL.gap).toBeGreaterThan(0);
      });
      And('카드는 최소 폭 이상, 최대 폭 이하다', () => {
        expect(fit.card).toBeLessThanOrEqual(RAIL.max);
        if (width >= RAIL.min) expect(fit.card).toBeGreaterThanOrEqual(RAIL.min);
      });
    },
  );
  ScenarioOutline('넘칠 때만 멈춤 자리마다 점이 있고, 지금 자리 점이 켜진다', ({ Given, When, Then }, ex) => {
    const count = Number(ex.장수);
    const fit = railFit(count, Number(ex.폭));
    let at = 0;
    Given('폭 <폭>px 줄에 카드 <장수>장', () => {});
    When('줄을 <넘긴 칸>칸만큼 넘기면', () => {
      // "끝" = 스크롤 끝(칸 배수보다 짧다): 끝 카드들이 한 화면에 들어온 자리.
      const max = (count - fit.per - 0.6) * (fit.card + RAIL.gap);
      at =
        ex['넘긴 칸'] === '끝'
          ? railAt(max, count, fit, max)
          : railAt(Number(ex['넘긴 칸']) * (fit.card + RAIL.gap), count, fit);
    });
    Then('점은 <점>개이고 <켜진 점>번째 점이 켜진다', () => {
      const stops = railStops(count, fit);
      expect(stops).toBe(Number(ex.점));
      expect(stops ? at + 1 : 0).toBe(Number(ex['켜진 점']));
    });
  });
  ScenarioOutline('마우스로는 화살표가 한 화면씩 넘기고 양 끝에서 멈춘다', ({ Given, When, Then }, ex) => {
    const count = Number(ex.장수);
    const fit = railFit(count, Number(ex.폭));
    let next = 0;
    Given('폭 <폭>px 줄에 카드 <장수>장, 지금 <지금>번째 자리', () => {});
    When('"<방향>" 화살표를 누르면', () => {
      next = railPage(Number(ex.지금) - 1, ex.방향 === '다음' ? 1 : -1, count, fit);
    });
    Then('<다음>번째 자리로 간다', () => expect(next + 1).toBe(Number(ex.다음)));
  });
});
