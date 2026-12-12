import { generateKeyPairSync } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
// 왕복 검증: 발급한 토큰을 앱(host)의 실제 확인기로 읽는다(테스트 전용 import).
import { createLicenseVerifier } from '../../host/src/license.ts';
import { type ClaimResult, createIssuer, TOKEN_MS } from './issue.ts';

// ISS-001 사례의 정본은 features/ISS-001.feature.
const feature = await loadFeature('apps/issuer/features/ISS-001.feature');
const DAY = 24 * 60 * 60 * 1000;
const keys = generateKeyPairSync('ed25519');
const privateKeyPem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const verify = createLicenseVerifier(keys.publicKey.export({ type: 'spki', format: 'pem' }).toString());
const ROLE = 'role-cowork';
const backer = { userId: '42', roles: ['everyone', ROLE] };

describeFeature(feature, ({ Scenario }) => {
  Scenario('후원 역할이 있으면 앱이 받아 주는 토큰을 준다', ({ Given, When, Then }) => {
    const issue = createIssuer({ privateKeyPem, roleId: ROLE, now: () => 1_000 });
    let got: ClaimResult;
    Given('후원 역할이 있는 Discord 사용자', () => {});
    When('라이선스를 요청하면', () => {
      got = issue(backer);
    });
    Then('받은 토큰은 앱의 확인기를 통과하고 35일 뒤에 만료된다', () => {
      if (!('token' in got)) throw new Error('발급 실패');
      expect(verify(got.token)).toEqual({
        ok: { plan: 'pro', holder: 'discord:42', issuedAt: 1_000, expiresAt: 1_000 + 35 * DAY },
      });
      expect(TOKEN_MS).toBe(35 * DAY);
    });
  });

  Scenario('후원 역할이 없으면 주지 않는다', ({ Given, When, Then }) => {
    const issue = createIssuer({ privateKeyPem, roleId: ROLE });
    let got: ClaimResult;
    Given('후원 역할이 없는 Discord 사용자', () => {});
    When('라이선스를 요청하면', () => {
      got = issue({ userId: '7', roles: ['everyone'] });
    });
    Then('"no-role"로 거절한다', () => expect(got).toEqual({ rejected: 'no-role' }));
  });

  Scenario('같은 사람은 하루 세 번까지', ({ Given, When, Then }) => {
    let t = 0;
    const issue = createIssuer({ privateKeyPem, roleId: ROLE, now: () => t });
    const results: ClaimResult[] = [];
    Given('후원 역할이 있는 Discord 사용자', () => {});
    When('하루에 네 번 요청하면', () => {
      for (let i = 0; i < 4; i++) results.push(issue(backer));
    });
    Then('네 번째는 "rate"로 거절하고 다음 날은 다시 받는다', () => {
      expect(results.map((r) => 'token' in r)).toEqual([true, true, true, false]);
      expect(results[3]).toEqual({ rejected: 'rate' });
      t = DAY;
      expect('token' in issue(backer)).toBe(true);
    });
  });
});
