import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { promptViews } from './lib/prompt-views';

const feature = await loadFeature('apps/web/features/GEN-001-prompt-views.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('gen_001_prompt_views 다듬어진 글이 있을 때만 두 가지로 나뉜다', ({ Given, When, Then }, ex) => {
    let asset = { prompt: '', usedPrompt: undefined as string | undefined };
    let views: string[] = [];
    Given('요청이 "<요청>"이고 실제 들어간 글이 "<실제>"인 결과가 있다', () => {
      asset = { prompt: ex['요청'], usedPrompt: ex['실제'] || undefined };
    });
    When('프롬프트 보기를 만들면', () => {
      views = promptViews(asset).map((v) => v.value);
    });
    Then('고를 수 있는 보기는 "<보기>"다', () => {
      expect(views.join(',')).toBe(ex['보기']);
    });
  });
});
