import { execFileSync } from 'node:child_process';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { PRIVATE_DIR, sensitive } from './rules/public-boundary.ts';

// PRIV-001 사례의 정본은 features/PRIV-001.feature.
const feature = await loadFeature('scripts/quality/features/PRIV-001.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('공개 파일의 한 줄에 사업 근거가 있으면 걸린다', ({ Given, When, Then }, v) => {
    let hit = false;
    Given('공개 파일의 한 줄 "<줄>"', () => {});
    When('민감어를 찾으면', () => {
      hit = sensitive(v.줄);
    });
    Then('걸림은 "<걸림>"이다', () => expect(hit ? '예' : '아니오').toBe(v.걸림));
  });

  Scenario('비공개 폴더는 Git이 추적하지 않는다', ({ Given, When, Then }) => {
    const file = `${PRIVATE_DIR}/decisions/ADR-P001--x--current.md`;
    let ignored = '';
    Given('비공개 폴더 안의 파일 경로', () => {});
    When('Git 무시 규칙을 확인하면', () => {
      ignored = execFileSync('git', ['check-ignore', '--no-index', file], { encoding: 'utf8' }).trim();
    });
    Then('그 파일은 무시된다', () => expect(ignored).toBe(file));
  });
});
