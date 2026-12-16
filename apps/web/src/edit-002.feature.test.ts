import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { imageRef } from './lib/options';

// EDIT-002 동작 사례의 정본은 features/EDIT-002.feature.
const feature = await loadFeature('apps/web/features/EDIT-002.feature');
const cell = (s: string | undefined) => (s === '-' ? undefined : s);

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('edit_002_image_ref 엔진에서 고친 워크플로의 이미지 칸 값을 읽는다', ({ Given, When, Then }, ex) => {
    let value: unknown;
    let got: ReturnType<typeof imageRef>;
    Given('이미지 칸 값 <값>', () => {
      value = JSON.parse(ex['값'] ?? 'null');
    });
    When('칸을 그리면', () => {
      got = imageRef(value);
    });
    Then('썸네일 파일은 <파일>, 이름은 <이름>', () => {
      expect([got.file, got.hint]).toEqual([cell(ex['파일']), cell(ex['이름'])]);
    });
  });
});
