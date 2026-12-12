import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { commitSubjectOk } from './commit-msg.ts';

// GIT-001 사례의 정본은 features/GIT-001.feature.
const feature = await loadFeature('scripts/quality/features/GIT-001.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('제목 줄의 형식을 판정한다', ({ Given, When, Then }, v) => {
    let ok = false;
    Given('커밋 제목 "<제목>"', () => {});
    When('형식을 검사하면', () => {
      ok = commitSubjectOk(v.제목);
    });
    Then('통과는 "<통과>"다', () => expect(ok ? '예' : '아니오').toBe(v.통과));
  });
});
