import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type AccountKeys, accountKeys, accountPassword } from '@bitten/contracts';
import { expect } from 'vitest';

// SHARE-005 사례의 정본은 features/SHARE-005.feature. 반복 횟수만 줄여 빠르게 돈다(형식은 같음).
const feature = await loadFeature('apps/host/features/SHARE-005.feature');
const FAST = 1_000;
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64url');

describeFeature(feature, ({ Scenario }) => {
  Scenario('비밀값에서 나온 인증값으로는 감싸기 키를 알 수 없다', ({ Given, When, Then, And }) => {
    const salt = new Uint8Array(16).fill(7);
    let keys: AccountKeys;
    Given('비밀값 "482913"과 계정 솔트', () => {});
    When('기기가 키를 나누면', async () => {
      keys = await accountKeys('482913', salt, FAST);
    });
    Then('인증값과 감싸기 키는 서로 다르다', () => expect(keys.auth).not.toBe(b64(keys.wrap)));
    And('같은 비밀값·솔트면 언제나 같은 값이다', async () =>
      expect(await accountKeys('482913', salt, FAST)).toEqual(keys),
    );
    And('다른 솔트면 인증값이 달라진다', async () =>
      expect((await accountKeys('482913', new Uint8Array(16), FAST)).auth).not.toBe(keys.auth),
    );
  });

  Scenario('비밀번호는 6자 이상 20자 이하', ({ Then, And }) => {
    Then('비밀번호 "abc12" 는 짧다고 거절된다', () => expect(accountPassword('abc12')).toEqual({ rejected: 'short' }));
    And('비밀번호 "abc123" 은 받는다', () => expect(accountPassword('abc123')).toEqual({ ok: 'abc123' }));
    And('비밀번호 "abcdefghij0123456789" 은 받는다', () =>
      expect(accountPassword('abcdefghij0123456789')).toHaveProperty('ok'),
    );
    And('비밀번호 "abcdefghij0123456789x" 는 길다고 거절된다', () =>
      expect(accountPassword('abcdefghij0123456789x')).toEqual({ rejected: 'long' }),
    );
  });
});
