import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { duplicateIds } from './rules/doc-ids.ts';

// DOC-001 사례의 정본은 features/DOC-001.feature.
const feature = await loadFeature('scripts/quality/features/DOC-001.feature');

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('같은 ID를 가진 문서 파일을 찾는다', ({ Given, When, Then }, v) => {
    let files: string[] = [];
    let got: string[] = [];
    Given('문서 파일 "<파일들>"', () => {
      files = v.파일들.split(' ');
    });
    When('겹치는 ID를 찾으면', () => {
      got = duplicateIds(files);
    });
    Then('겹친 ID는 "<겹침>"이다', () => expect(got.join(' ')).toBe(v.겹침));
  });
});
