import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { RAIL, type RailFit, railFit } from '@bitten/ui';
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
});
