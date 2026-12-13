import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { Paywall, Tier } from '@bitten/domain';
import { expect } from 'vitest';
import { createPlanService } from './plan.ts';
import { createMemoryStore } from './store.ts';

// LIC-003 사례의 정본은 features/LIC-003.feature. 초대 경로 연결은 lic_003_invite.
const feature = await loadFeature('apps/host/features/LIC-003.feature');
const service = (tier: Tier, paywall: Paywall) =>
  createPlanService({ store: createMemoryStore(), now: () => 1, licenseKey: '', dev: { tier, paywall } });
const outcome = (run: () => void) => {
  try {
    run();
    return '허용';
  } catch (e) {
    return (e as { code?: string }).code === 'plan.proRequired' ? '거부' : String(e);
  }
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('페이월이 켜지면 무료 등급은 새 초대를 만들지 못한다', ({ Given, When, Then }, v) => {
    let plan = service('free', 'off');
    let got = '';
    Given('페이월은 "<페이월>"이고 등급은 "<등급>"이다', () => {
      plan = service(v.등급 as Tier, v.페이월 as Paywall);
    });
    When('새 초대를 만들면', () => {
      got = outcome(() => plan.require('share'));
    });
    Then('결과는 "<결과>"다', () => expect(got).toBe(v.결과));
  });

  Scenario('잠긴 기능 목록에 함께 쓰기가 있다', ({ Given, When, Then }) => {
    let plan = service('free', 'off');
    let locked: readonly string[] = [];
    Given('페이월은 "on"이고 등급은 "free"다', () => {
      plan = service('free', 'on');
    });
    When('등급을 물으면', () => {
      locked = plan.get().locked;
    });
    Then('잠긴 기능 목록에 share가 있다', () => expect(locked).toContain('share'));
  });
});
