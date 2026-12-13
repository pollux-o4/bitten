import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type AccountKeys, accountKeys, accountPassword } from '@bitten/contracts';
import { afterSignin, SIGNIN_FRESH, signinBlockedUntil, signinWaitMs } from '@bitten/domain';
import { expect } from 'vitest';
import type { HttpError } from './errors.ts';
import { createSharePolicy } from './share.ts';
import { createMemberAccounts } from './share-account.ts';
import { createMemoryStore } from './store.ts';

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

  Scenario('연속으로 틀리면 5회째부터 기다린다', ({ Then, And }) => {
    Then('연속 실패 횟수별 대기는 다음과 같다', (_, rows: Array<Record<string, string>>) => {
      for (const r of rows) expect(signinWaitMs(Number(r.실패))).toBe(Number(r['대기(분)']) * 60_000);
    });
    And('대기 중에는 시도할 수 없고 성공하면 처음으로 돌아간다', () => {
      let s = SIGNIN_FRESH;
      for (let i = 0; i < 5; i++) s = afterSignin(s, false, 0);
      expect(signinBlockedUntil(s, 59_999)).toBe(60_000);
      expect(signinBlockedUntil(s, 60_000)).toBeUndefined();
      expect(afterSignin(s, true, 60_000)).toEqual(SIGNIN_FRESH);
    });
  });

  Scenario('없는 닉네임도 솔트를 받아 존재가 드러나지 않는다', ({ Given, When, Then, And }) => {
    const store = createMemoryStore();
    const share = createSharePolicy({
      store,
      now: () => 1,
      remote: async () => ({ tailscale: 'running' }),
      cancel: async () => undefined,
    });
    const accounts = createMemberAccounts({ now: () => 1, share });
    let ghost: unknown[] = [];
    const statusOf = (p: Promise<unknown>) =>
      p.then(
        () => 0,
        (e: HttpError) => [e.status, e.code],
      );
    Given('방에 "민지" 계정이 있다', async () => {
      share.setEnabled(true);
      const { code } = await share.invite();
      const salt = 'A'.repeat(22);
      await share.join(
        {
          code,
          name: '민지',
          account: { auth: 'right', authSalt: salt, wrapSalt: salt, wrappedKey: 'k', acknowledged: true },
        },
        'a',
      );
    });
    When('없는 닉네임 "유령"의 솔트를 두 번 받으면', async () => {
      ghost = [await accounts.salts('유령', 'b'), await accounts.salts('유령', 'c')];
    });
    Then('두 번 모두 같은 형식·같은 값이다', () => {
      expect(ghost[0]).toEqual(ghost[1]);
      expect(ghost[0]).toMatchObject({ authSalt: expect.stringMatching(/^[\w-]{22}$/) });
    });
    And('로그인 실패는 비밀번호가 틀린 "민지"와 같은 401이다', async () => {
      const ghostFail = await statusOf(accounts.signin({ name: '유령', auth: 'x' }, 'd'));
      expect(await statusOf(accounts.signin({ name: '민지', auth: 'x' }, 'e'))).toEqual(ghostFail);
      expect(ghostFail).toEqual([401, 'share.signinFailed']);
    });
  });
});
