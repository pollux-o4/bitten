import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { fitFor, withSizes } from './lib/officialTemplates';

const feature = await loadFeature('apps/web/features/WF-002-fit.feature');
const num = (s: string | undefined) => (s === '-' || s === undefined ? undefined : Number(s));

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('wf_002_fit 가장 큰 모델은 GPU, 모델 전체는 RAM과 견주어 판정한다', ({ Given, When, Then }, ex) => {
    let verdict: string | undefined;
    let hw = {};
    let models = withSizes([], []);
    Given('모델 크기가 {string}GB이고 이 PC가 GPU {string}GB, RAM {string}GB이다', () => {
      // 크기는 host가 따로 알려 준다(withSizes) — 모르는 크기(?)는 붙지 않는다.
      const sizes: string[] = String(ex['크기'] ?? '').split(',');
      const bare = sizes.map((_, i) => ({ name: `m${i}`, directory: 'd' }));
      const known = sizes.flatMap((g, i) =>
        g === '?' ? [] : [{ name: `m${i}`, directory: 'd', size: Number(g) * 2 ** 30 }],
      );
      models = withSizes(bare, known);
      hw = { vram: num(String(ex['GPU'])), ram: num(String(ex['RAM'])) };
    });
    When('구동 판정을 내리면', () => {
      verdict = fitFor(models, hw)?.fit;
    });
    Then('판정은 {string}이다', () => {
      expect(verdict ?? '없음').toBe(ex['판정']);
    });
  });
});
