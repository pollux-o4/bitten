import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { canUnpublish, type Outcome, type SharedCopy, sharedCopy } from '@bitten/domain';
import { expect } from 'vitest';

// SHARE-006 사례의 정본은 features/SHARE-006.feature. 앱 흐름 연결은 share_006_gallery_wiring.
const feature = await loadFeature('apps/host/features/SHARE-006.feature');
const mine: Outcome = { image: new Uint8Array([1, 2, 3]), settings: { prompt: '고양이' } };
const actorOf = (who: string) => ({ id: who === '방장' ? 'host' : who, host: who === '방장' });

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  Scenario('동의 없이는 올리지 않는다', ({ Given, When, Then }) => {
    let got: SharedCopy;
    Given('내 결과 하나', () => {});
    When('동의하지 않고 올리면', () => {
      got = sharedCopy(mine, { agreed: false, withSettings: true });
    });
    Then('동의가 필요하다고 거절된다', () => expect(got).toEqual({ rejected: 'consent' }));
  });

  ScenarioOutline('설정값은 고른 때만 함께 간다', ({ Given, When, Then }, v) => {
    let got: SharedCopy;
    Given('내 결과 하나', () => {});
    When('동의하고 설정값 함께를 "<함께>"로 올리면', () => {
      got = sharedCopy(mine, { agreed: true, withSettings: v.함께 === '켬' });
    });
    Then('사본에 설정값이 "<있음>"', () => expect('ok' in got && 'settings' in got.ok).toBe(v.있음 === '있다'));
  });

  ScenarioOutline('올린 사람과 방장만 내린다', ({ Given, When, Then }, v) => {
    let got = '';
    Given('"ann"이 올린 공용 항목', () => {});
    When('"<누가>"가 내리면', () => {
      got = canUnpublish(actorOf(v.누가), 'ann') ? '허용' : '거부';
    });
    Then('결과는 "<결과>"다', () => expect(got).toBe(v.결과));
  });
});
