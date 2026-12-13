import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { canUnpublish, type Outcome, type SharedCopy, sharedCopy } from '@bitten/domain';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createPlanService } from './plan.ts';
import type { Who } from './share-access.ts';
import { createSharedGallery } from './shared-gallery.ts';
import { createMemoryStore } from './store.ts';

// SHARE-006 사례의 정본은 features/SHARE-006.feature. 앱 흐름 연결은 share_006_gallery_wiring.
const feature = await loadFeature('apps/host/features/SHARE-006.feature');
const mine: Outcome = { image: new Uint8Array([1, 2, 3]), settings: { prompt: '고양이' } };
const actorOf = (who: string) => ({ id: who === '방장' ? 'host' : who, host: who === '방장' });

// 서비스 사례: 메모리 저장소 + 개발 등급 스위치(가짜 엔진·GPU 없음).
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex').toString('base64url');
const room = () => {
  const store = createMemoryStore();
  const plan = createPlanService({ store, now: () => 1, licenseKey: '', dev: { tier: 'pro', paywall: 'on' } });
  const gallery = createSharedGallery({ store, now: () => 1, plan, note: () => {} });
  const ann: Who = { kind: 'member', member: { id: 'ann', createdAt: 1, name: 'ann', jobs: [] } };
  return { store, plan, gallery, ann, put: () => gallery.publish(ann, { image: PNG, agreed: true }) };
};
const status = (fn: () => unknown) => {
  try {
    fn();
    return 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : 500;
  }
};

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

  Scenario('내려도 내 봉인본은 그대로다', ({ Given, When, Then }) => {
    const r = room();
    let id = '';
    Given('봉인본이 있는 내 결과를 올린 공용 항목', () => {
      r.store.sealed.save({ id: 'out', createdAt: 1, data: 'c2VhbGVk' });
      id = r.put().id;
    });
    When('내가 내리면', () => r.gallery.unpublish(r.ann, id));
    Then('공용 갤러리에서 사라지고 봉인본은 남는다', () => {
      expect(r.gallery.list(r.ann, { offset: 0, order: 'new' })).toEqual([]);
      expect(r.store.sealed.get('out')).toBeDefined();
    });
  });

  Scenario('방장 Pro가 끝나면 보기·올리기는 402, 사본은 남는다', ({ Given, When, Then, And }) => {
    const r = room();
    const all = { offset: 0, order: 'new' } as const;
    Given('Pro 방에 올린 공용 항목', () => void r.put());
    When('방장의 Pro가 끝나면', () => void r.plan.update({ dev: { tier: 'free' } }));
    Then('보기와 올리기는 402다', () => {
      expect([status(() => r.gallery.list(r.ann, all)), status(r.put)]).toEqual([402, 402]);
    });
    And('다시 Pro가 되면 그 항목이 그대로 보인다', () => {
      r.plan.update({ dev: { tier: 'pro' } });
      expect(r.gallery.list(r.ann, all)).toHaveLength(1);
    });
  });
});
