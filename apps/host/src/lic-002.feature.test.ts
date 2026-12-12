import { generateKeyPairSync } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createPlanService, type DevPlan, devPlanFromEnv } from './plan.ts';
import { createMemoryStore } from './store.ts';

// LIC-002 사례의 정본은 features/LIC-002.feature.
const feature = await loadFeature('apps/host/features/LIC-002.feature');
const DAY = 86_400_000;
const releaseKey = generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }).toString();
const service = (dev: DevPlan, licenseKey = '') =>
  createPlanService({ store: createMemoryStore(), now: () => DAY, licenseKey, dev });
const outcome = (run: () => void) => {
  try {
    run();
    return '허용';
  } catch (e) {
    return (e as { code?: string }).code === 'plan.proRequired' ? '거부' : String(e);
  }
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('페이월이 켜지면 무료 등급은 Pro 기능을 쓰지 못한다', ({ Given, When, Then }, v) => {
    let plan = service({});
    let got = '';
    Given('페이월은 "<페이월>"이고 등급은 "<등급>"이다', () => {
      plan = service({ tier: v.등급, paywall: v.페이월 });
    });
    When('두 번째 ComfyUI를 추가하면', () => {
      got = outcome(() => plan.require('multiEngine'));
    });
    Then('결과는 "<결과>"다', () => expect(got).toBe(v.결과));
  });

  Scenario('페이월이 켜지면 무료 등급의 MCP 연결은 거부한다', ({ Given, When, Then }) => {
    let plan = service({});
    let got = '';
    Given('페이월은 "on"이고 등급은 "free"다', () => {
      plan = service({ tier: 'free', paywall: 'on' });
    });
    When('MCP로 연결하면', () => {
      got = outcome(() => plan.require('mcp'));
    });
    Then('402 응답과 잠긴 기능 목록에 mcp가 있다', () => {
      expect(got).toBe('거부');
      expect(plan.get().locked).toContain('mcp');
    });
  });

  Scenario('개발 빌드는 설정에서 등급과 페이월을 바로 바꾼다', ({ Given, When, Then }) => {
    const plan = service({});
    Given('서명 공개키가 없는 개발 빌드다', () => expect(plan.get().dev).toBeDefined());
    When('개발자 스위치로 등급 "pro"와 페이월 "on"을 고르면', () => {
      plan.update({ dev: { tier: 'pro', paywall: 'on' } });
    });
    Then('등급은 pro이고 잠긴 기능은 없다', () => expect(plan.get()).toMatchObject({ tier: 'pro', locked: [] }));
  });

  Scenario('판매 빌드는 개발자 스위치를 거부한다', ({ Given, When, Then }) => {
    let plan = service({});
    let status = 0;
    Given('서명 공개키가 들어간 판매 빌드에 .env 개발 등급 "pro"가 있다', () => {
      plan = service(devPlanFromEnv({ BITTEN_DEV_TIER: 'pro', BITTEN_DEV_PAYWALL: 'on' }), releaseKey);
    });
    When('등급을 묻거나 개발자 스위치를 쓰면', () => {
      try {
        plan.update({ dev: { tier: 'pro' } });
      } catch (e) {
        status = (e as { status: number }).status;
      }
    });
    Then('.env 값은 무시되고 스위치는 403이다', () => {
      expect(plan.get()).toMatchObject({ tier: 'free' });
      expect(plan.get().dev).toBeUndefined();
      expect(status).toBe(403);
    });
  });
});
