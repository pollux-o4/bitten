import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { predicateEndings } from './rules/doc-style.ts';

const feature = await loadFeature('scripts/quality/features/DOC-002.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('서술어미로 끝나는 문장만 센다', ({ Given, When, Then }, v) => {
    let body = '';
    let got = -1;
    Given('문서 본문 "<본문>"', () => {
      body = v.본문;
    });
    When('서술어미 문장을 세면', () => {
      got = predicateEndings(body);
    });
    Then('개수는 <개수>이다', () => expect(got).toBe(Number(v.개수)));
  });
});
