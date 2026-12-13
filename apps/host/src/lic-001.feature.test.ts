import { generateKeyPairSync } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createLicenseSigner, createLicenseVerifier, type LicenseCheck } from '@bitten/contracts/license-token';
import { GRACE_MS, graceEndsAt, type LicenseTerm, type Tier, TRIAL_MS, tierOf } from '@bitten/domain';
import { afterEach, expect, vi } from 'vitest';
import { createPlanService } from './plan.ts';
import { createMemoryStore } from './store.ts';

// LIC-001 사례의 정본은 features/LIC-001.feature.
const feature = await loadFeature('apps/host/features/LIC-001.feature');
const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const issuer = generateKeyPairSync('ed25519');
const stranger = generateKeyPairSync('ed25519');
const pem = issuer.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const b64 = (s: string) => Buffer.from(s).toString('base64url');
const pemOf = (k: typeof issuer) => k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
// 형식 밖 본문(잘못된 본문 사례)도 서명할 수 있게 코덱 서명기를 타입만 풀어 쓴다.
const token = (body: unknown, key = issuer) => createLicenseSigner(pemOf(key))(body as never);
const pro = { plan: 'pro', holder: 'buyer-1', issuedAt: NOW - DAY };
const tokens: Record<string, string> = {
  '점 없음': 'abc',
  '다른 키 서명': token(pro, stranger),
  '본문 바꿈': `${b64(JSON.stringify({ ...pro, holder: 'x' }))}.${token(pro).split('.')[1]}`,
  '잘못된 본문': token({ plan: 'free', holder: 'h', issuedAt: 1 }),
};
const licenses: Record<string, LicenseTerm | undefined> = {
  없음: undefined,
  유효: { expiresAt: NOW + DAY },
  '유예 중': { expiresAt: NOW - DAY },
  만료: { expiresAt: NOW - 4 * DAY },
};
const firstImages: Record<string, number | undefined> = {
  아직: undefined,
  '13일 전': NOW - 13 * DAY,
  '15일 전': NOW - 15 * DAY,
  내일: NOW + DAY,
};
const verifyLicense = createLicenseVerifier(pem);
afterEach(() => vi.unstubAllGlobals());

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let check: LicenseCheck;
  Scenario('네트워크 없이 서명된 라이선스를 확인한다', ({ Given, When, Then }) => {
    Given('네트워크가 끊겨 있다', () => {
      vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    });
    When('발급 키로 서명한 Pro 토큰을 확인하면', () => {
      check = verifyLicense(token(pro));
    });
    Then('라이선스가 통과하고 등급은 pro다', () => {
      expect(check).toEqual({ ok: pro });
      expect(tierOf({ license: 'ok' in check ? check.ok : undefined, now: NOW })).toBe('pro');
    });
  });

  ScenarioOutline('위조·손상된 토큰은 거절한다', ({ When, Then }, ex) => {
    When('"<토큰>" 토큰을 확인하면', () => {
      check = verifyLicense(tokens[ex.토큰] ?? '');
    });
    Then('"<사유>"로 거절한다', () => expect(check).toEqual({ rejected: ex.사유 }));
  });

  Scenario('그림을 지워도 체험은 다시 시작되지 않는다', ({ Given, When, Then }) => {
    const store = createMemoryStore();
    const plan = createPlanService({ store, now: () => NOW, licenseKey: pem });
    const asset = {
      id: 'a1',
      jobId: 'j',
      name: 'a.png',
      prompt: 'p',
      model: 'm',
      width: 1,
      height: 1,
      seed: 1,
      createdAt: NOW - 15 * DAY,
      location: 'library' as const,
      favorite: false,
      tags: [],
    };
    Given('첫 그림을 15일 전에 만들었다', async () => {
      await store.assets.put(asset, new Uint8Array(1));
      expect(plan.get().tier).toBe('free');
    });
    When('그림을 모두 지우고 등급을 물으면', () => {
      store.assets.delete('a1');
    });
    Then('등급은 free다', () => expect(plan.get()).toMatchObject({ tier: 'free', reportConsent: 'unasked' }));
  });

  ScenarioOutline('등급은 라이선스와 첫 이미지 시각으로 정한다', ({ Given, When, Then }, ex) => {
    let tier: Tier;
    Given('라이선스는 "<라이선스>"이고 첫 이미지는 "<첫 이미지>"다', () => {
      expect(TRIAL_MS).toBe(14 * DAY);
    });
    When('지금 등급을 정하면', () => {
      tier = tierOf({ license: licenses[ex.라이선스], firstImageAt: firstImages[ex['첫 이미지']], now: NOW });
    });
    Then('등급은 "<등급>"이다', () => expect(tier).toBe(ex.등급));
  });

  Scenario('결제 기간이 끝나면 3일 유예 동안 Pro이고 유예 끝을 알린다', ({ Given, When, Then }) => {
    const license = { expiresAt: NOW - DAY };
    let tier: Tier;
    Given('결제 기간이 하루 전에 끝난 라이선스', () => expect(GRACE_MS).toBe(3 * DAY));
    When('등급을 정하면', () => {
      tier = tierOf({ license, now: NOW });
    });
    Then('등급은 pro이고 유예는 이틀 뒤에 끝난다', () => {
      expect(tier).toBe('pro');
      expect(graceEndsAt({ license, now: NOW })).toBe(NOW + 2 * DAY);
    });
  });

  Scenario('시계를 되돌려도 라이선스 만료가 늦춰지지 않는다', ({ Given, When, Then }) => {
    const license = { expiresAt: NOW };
    const seenAt = NOW + 4 * DAY;
    let tier: Tier;
    Given('유예까지 끝난 라이선스를 이 기기가 이미 확인했다', () => {});
    When('시계를 결제 기간 안으로 되돌리고 등급을 정하면', () => {
      tier = tierOf({ license, now: NOW - DAY, seenAt });
    });
    Then('등급은 pro가 아니다', () => expect(tier).not.toBe('pro'));
  });
});
