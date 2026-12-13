import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { restIssues } from './rules/rest.ts';

// API-001 사례의 정본은 features/API-001.feature.
const feature = await loadFeature('scripts/quality/features/API-001.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('경로 하나를 판정한다', ({ When, Then }, v) => {
    let got: ReturnType<typeof restIssues>;
    When('경로 "<경로>"를 재면', () => {
      got = restIssues([v.경로]);
    });
    Then('동사 조각은 "<동사>"이고 모양 위반은 "<모양>"이다', () =>
      expect([got.verbs.map((x) => x.verb).join(' '), got.shape.join(' ')]).toEqual([v.동사, v.모양]),
    );
  });
});
