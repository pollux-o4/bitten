import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { ko } from './ko';
import { copyViolations } from './rules';
import { interpolate } from './t';

// UI-005 사례의 정본은 apps/web/features/UI-005.feature.
const feature = await loadFeature('apps/web/features/UI-005.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('이름 뒤 조사는 받침에 맞춰 하나로 고른다', ({ Given, When, Then }, v) => {
    let template = '';
    let got = '';
    Given('문구 "<틀>"', () => {
      template = v.틀;
    });
    When('이름 "<이름>"을 넣으면', () => {
      got = interpolate(template, { name: v.이름 });
    });
    Then('"<결과>"로 보인다', () => expect(got).toBe(v.결과));
  });

  Scenario('사전 문구에는 이름 없는 조사 표시·개발 용어·묻지 않은 안심 꼬리말이 없다', ({ Given, When, Then }) => {
    let dict: Record<string, string> = {};
    let bad: string[] = [];
    Given('한국어 사전', () => {
      dict = ko;
    });
    When('문구 규칙으로 훑으면', () => {
      bad = copyViolations(dict);
    });
    Then('어긋난 키가 없다', () => expect(bad).toEqual([]));
  });
});
