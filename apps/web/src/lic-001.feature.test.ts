import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { PlanDto } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { createSSRApp, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';

// LIC-001 화면 사례의 정본은 features/LIC-001.feature. 가짜 API → usePlan → 배너·설정 칸 연결(lic_001_grace_wiring).
const feature = await loadFeature('apps/web/features/LIC-001.feature');
const fake = vi.hoisted(() => ({ plan: undefined as PlanDto | undefined }));
vi.mock('./lib/api', () => ({ api: { plan: async () => fake.plan, patchPlan: async () => fake.plan } }));

const load = () =>
  Promise.all([import('./views/GraceNotice.vue'), import('./views/settings/PlanSettings.vue'), import('./lib/plan')]);
// 변환은 파일을 불러올 때 한 번(단계 제한 시간 밖에서). resetModules 뒤 다시 불러도 변환 캐시를 쓴다.
await load();
const render = async () => {
  vi.resetModules(); // usePlan 공유 상태를 시나리오마다 새로
  const [{ default: GraceNotice }, { default: PlanSettings }, { usePlan }] = await load();
  usePlan();
  await vi.waitFor(() => expect(usePlan().plan.value).toBeDefined());
  await nextTick();
  const html = async (c: object) => renderToString(createSSRApp(c));
  return { banner: await html(GraceNotice), settings: await html(PlanSettings) };
};
const DAY = 86_400_000;

describeFeature(feature, ({ Scenario }) => {
  let out = { banner: '', settings: '' };
  Scenario('lic_001_grace_wiring 결제 유예 중이면 앱 위 배너와 Pro 포함 목록이 뜬다', ({ Given, When, Then, And }) => {
    Given('host가 유예 2일 남은 Pro 등급을 준다', () => {
      fake.plan = { tier: 'pro', graceEndsAt: Date.now() + 2 * DAY, reportConsent: 'denied', locked: [] };
    });
    When('앱이 이용 등급을 불러오면', async () => {
      out = await render();
    });
    Then('앱 위에 "결제 확인 필요" 배너와 "새 토큰 받기"가 보인다', () => {
      expect(out.banner).toContain('결제 확인 필요 · 2일 남음');
      expect(out.banner).toContain('새 토큰 받기');
    });
    And('설정 이용 칸에 Pro 기능 3개가 잠김 없이 보인다', () => {
      expect(out.settings.match(/pro__item/g)).toHaveLength(3);
      expect(out.settings).not.toContain('is-locked');
    });
  });

  Scenario('무료 등급이면 잠긴 Pro 기능에 자물쇠가 붙는다', ({ Given, When, Then, And }) => {
    Given('host가 Pro 기능이 모두 잠긴 무료 등급을 준다', () => {
      fake.plan = { tier: 'free', reportConsent: 'denied', locked: ['multiEngine', 'mcp', 'share'] };
    });
    When('앱이 이용 등급을 불러오면', async () => {
      out = await render();
    });
    Then('앱 위 배너는 없다', () => {
      expect(out.banner).not.toContain('grace');
    });
    And('설정 이용 칸의 Pro 기능 3개가 모두 잠김으로 보인다', () => {
      expect(out.settings.match(/is-locked/g)).toHaveLength(3);
    });
  });
});
