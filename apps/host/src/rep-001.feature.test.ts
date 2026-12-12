import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createPlanService } from './plan.ts';
import { type Consent, createErrorReporter, type ErrorReport } from './report.ts';
import { createMemoryStore } from './store.ts';

// REP-001 사례의 정본은 features/REP-001.feature.
const feature = await loadFeature('apps/host/features/REP-001.feature');
const boom = { code: 'job.failed', message: '프롬프트: 비밀 고양이', path: '/home/me/models' };

describeFeature(feature, ({ Scenario }) => {
  const setup = (initial: Consent, fail = false) => {
    const sent: ErrorReport[] = [];
    let consent = initial;
    const report = createErrorReporter({
      consent: () => consent,
      version: '1.0.0',
      now: () => 42,
      send: async (r) => {
        if (fail) throw new Error('down');
        sent.push(r);
      },
    });
    return { sent, report, grant: () => (consent = 'granted') };
  };

  Scenario('동의 전에는 한 건도 보내지 않는다', ({ Given, When, Then }) => {
    const s = setup('unasked');
    Given('오류 보고 동의를 묻지 않았다', () => {});
    When('오류가 나고 나중에 동의하면', async () => {
      await s.report(boom);
      s.grant();
    });
    Then('보낸 것은 0건이다', () => expect(s.sent).toEqual([]));
  });

  Scenario('동의는 저장되고 기본은 묻지 않음이다', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    const fresh = () => createPlanService({ store, now: () => 1, licenseKey: '' });
    Given('새로 설치한 host', () => expect(fresh().consent()).toBe('unasked'));
    When('오류 보고에 동의하면', () => {
      fresh().update({ reportConsent: 'granted' });
    });
    Then('다시 물어도 동의 상태다', () => expect(fresh().get().reportConsent).toBe('granted'));
  });

  Scenario('동의하면 코드·버전·시각만 보낸다', ({ Given, When, Then }) => {
    const s = setup('granted');
    Given('오류 보고에 동의했다', () => {});
    When('프롬프트가 담긴 오류가 두 번 나면', async () => {
      await s.report(boom);
      await s.report(boom);
    });
    Then('한 번만 보내고 내용은 코드·버전·시각뿐이다', () =>
      expect(s.sent).toEqual([{ code: 'job.failed', version: '1.0.0', at: 42 }]),
    );
  });

  Scenario('보내기 실패는 앱을 막지 않는다', ({ Given, When, Then }) => {
    const s = setup('granted', true);
    let done: Promise<void>;
    Given('오류 보고에 동의했고 보내기가 실패한다', () => {});
    When('오류가 나면', () => {
      done = s.report(boom);
    });
    Then('보고는 조용히 끝난다', async () => expect(await done).toBeUndefined());
  });
});
