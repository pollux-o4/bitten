import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { runSettings } from './lib/photo-source';

const feature = await loadFeature('apps/web/features/SHARE-008.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline(
    'share_008_settings 봉인을 푼 실행 값은 프롬프트와 바꾼 값만 꺼내고 깨진 본문은 비운다',
    ({ Given, Then }, ex) => {
      let got: ReturnType<typeof runSettings>;
      Given("푼 본문이 '<본문>'이다", () => {
        got = runSettings(new TextEncoder().encode(ex['본문']));
      });
      Then('프롬프트는 {string}이고 바꾼 값은 <개수>개다', () => {
        expect(got.prompt ?? '').toBe(ex['프롬프트']);
        expect(Object.keys(got.values ?? {})).toHaveLength(Number(ex['개수']));
      });
    },
  );
});
