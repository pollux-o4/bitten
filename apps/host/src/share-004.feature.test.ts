import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { createMemberPasskeys, type PasskeyCrypto } from './member-passkey.ts';
import { createSharePolicy, MEMBER_COOKIE } from './share.ts';
import type { MemberRecord } from './share-records.ts';
import { createMemoryStore } from './store.ts';

// SHARE-004 사례의 정본은 features/SHARE-004.feature. 서명 검증은 가짜(진짜는 member-passkey-webauthn.ts 어댑터).
const feature = await loadFeature('apps/host/features/SHARE-004.feature');
const HERE = 'https://pc.tail.ts.net';

/** 가짜 인증기 응답: 자격 id·도전값·주소·서명 횟수를 그대로 싣는다. 검증은 도전값·주소가 맞을 때만 통과. */
const fake: PasskeyCrypto = {
  registerOptions: async ({ challenge }) => ({ challenge }),
  loginOptions: async ({ challenge }) => ({ challenge }),
  verifyRegister: async ({ response, challenge, origin }) =>
    response.challenge === challenge && response.origin === origin
      ? { id: String(response.id), publicKey: 'pk', counter: 0 }
      : undefined,
  verifyLogin: async ({ response, challenge, origin }) =>
    response.challenge === challenge && response.origin === origin ? { counter: Number(response.counter) } : undefined,
};

function room() {
  let t = 1_000;
  const store = createMemoryStore();
  const share = createSharePolicy({
    store,
    now: () => t,
    remote: async () => ({ tailscale: 'running' }),
    cancel: async () => undefined,
  });
  share.setEnabled(true);
  const keys = createMemberPasskeys({ store, now: () => t, crypto: fake, share });
  const join = async (name: string) => {
    const { code } = await share.invite();
    return share.join({ code, name }, `ip-${name}`);
  };
  const register = async (member: MemberRecord, id: string) => {
    const { challenge } = (await keys.registerOptions(member, HERE)) as { challenge: string };
    await keys.register(member, { challenge, response: { id, challenge, origin: HERE } }, HERE);
  };
  const login = async (
    id: string,
    opts: { origin?: string; counter?: number; reuse?: boolean; wait?: number } = {},
  ) => {
    const origin = opts.origin ?? HERE;
    const { challenge } = (await keys.loginOptions(origin, 'ip-laptop')) as { challenge: string };
    t += opts.wait ?? 0;
    const dto = { challenge, response: { id, challenge, origin, counter: opts.counter ?? 0 } };
    if (opts.reuse) await keys.login(dto, origin, 'ip-laptop');
    return keys.login(dto, origin, 'ip-laptop');
  };
  const who = (session: string) =>
    share.identify({ headers: { cookie: `${MEMBER_COOKIE}=${session}`, host: 'x' } } as never);
  return { share, join, register, login, who, keys };
}
const status = async (p: () => Promise<unknown>) => {
  try {
    await p();
    return 200;
  } catch (e) {
    return e instanceof HttpError ? e.status : 500;
  }
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  Scenario('다른 기기에서 패스키로 들어오면 같은 참여자로 이어 쓴다', ({ Given, When, Then }) => {
    const r = room();
    let phone = '';
    let laptop = '';
    Given('참여자 "민지"가 휴대폰에서 패스키를 등록했다', async () => {
      const { member, session } = await r.join('민지');
      phone = session;
      await r.register(member, 'cred-1');
    });
    When('노트북에서 그 패스키로 들어오면', async () => {
      laptop = (await r.login('cred-1')).session;
    });
    Then('노트북 세션은 "민지"이고 휴대폰 세션도 그대로 쓸 수 있다', async () => {
      const a = await r.who(laptop);
      const b = await r.who(phone);
      expect([a.kind === 'member' && a.member.name, b.kind === 'member' && b.member.id]).toEqual([
        '민지',
        a.kind === 'member' && a.member.id,
      ]);
    });
  });

  Scenario('참여자당 패스키는 다섯 개까지다', ({ Given, When, Then }) => {
    const r = room();
    let member: MemberRecord;
    Given('참여자 "민지"가 패스키 5개를 등록했다', async () => {
      member = (await r.join('민지')).member;
      for (let i = 0; i < 5; i++) await r.register(member, `cred-${i}`);
    });
    let got = 0;
    When('여섯 번째 패스키를 등록하면', async () => {
      got = await status(() => r.register(member, 'cred-6'));
    });
    Then('응답은 "409"다', () => expect(got).toBe(409));
  });

  ScenarioOutline('패스키 들어가기를 거절하는 경우', ({ Given, When, Then }, ex) => {
    const r = room();
    let member: MemberRecord;
    let got = 0;
    Given('참여자 "민지"가 휴대폰에서 패스키를 등록했다', async () => {
      member = (await r.join('민지')).member;
      await r.register(member, 'cred-1');
      await r.login('cred-1', { counter: 3 }); // 기준 서명 횟수 3
    });
    When('<상황>', async () => {
      const cases: Record<string, () => Promise<unknown>> = {
        '같은 도전값으로 두 번 들어오면': () => r.login('cred-1', { counter: 9, reuse: true }),
        '도전값을 받고 5분 넘게 지나 들어오면': () => r.login('cred-1', { counter: 9, wait: 5 * 60_000 + 1 }),
        '다른 주소에서 그 패스키로 들어오면': () => r.login('cred-1', { counter: 9, origin: 'https://evil.example' }),
        '서명 횟수가 줄어든 응답으로 들어오면': () => r.login('cred-1', { counter: 2 }),
        '제공자가 민지를 내보낸 뒤 들어오면': async () => {
          await r.share.kick(member.id);
          return r.login('cred-1', { counter: 9 });
        },
      };
      got = await status(cases[ex.상황] ?? (async () => undefined));
    });
    Then('응답은 "401"이다', () => expect(got).toBe(401));
  });
});

// 허용 목록(SHARE-001 8과 같은 판정): 새 기기는 세션 없이 들어가기만, 등록은 참여자만.
import { API } from '@bitten/contracts';
import { it } from 'vitest';

it('share_004_passkey_paths_admit', () => {
  const { share } = room();
  const guest = { kind: 'guest' } as const;
  const member = { kind: 'member', member: { id: 'm' } } as never;
  const can = (who: never | typeof guest, path: string) => {
    try {
      share.admit(who, 'POST', path);
      return true;
    } catch {
      return false;
    }
  };
  expect([
    can(guest, API.memberSessionChallenges),
    can(guest, API.memberSessions),
    can(guest, API.memberPasskeyChallenges),
    can(member, API.memberPasskeys),
  ]).toEqual([true, true, false, true]);
});
