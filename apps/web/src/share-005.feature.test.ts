import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { minutesLeft } from './lib/member-account';
import { deviceKey } from './lib/member-keys';
import { useMemberSession } from './lib/use-member-session';

// SHARE-005 화면 연결의 정본은 features/SHARE-005.feature. host는 가짜 fetch(경로·메서드별 응답).
const feature = await loadFeature('apps/web/features/SHARE-005.feature');
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA';
const NOW = 1_000_000;
const error = (status: number, code: string, params?: object) =>
  new Response(JSON.stringify({ code, message: code, ...(params ? { params } : {}) }), { status });

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_005_login_wiring 계정을 만들고 다른 기기에서 로그인하다 잠긴다', ({ Given, When, Then }) => {
    let session: ReturnType<typeof useMemberSession>;
    const sent: string[] = [];
    let signinReply: Response;
    Given('초대 링크로 온 기기와 계정을 받는 가짜 host', () => {
      const json = (body: unknown) => () => new Response(JSON.stringify(body));
      const routes: Record<string, () => Response> = {
        [API.memberSalts]: json({ authSalt: SALT, wrapSalt: SALT }),
        [API.memberPasswordSessions]: () => signinReply,
        [API.memberSessionCurrent]: () => new Response(null, { status: 204 }),
        [API.shareJoin]: json({ name: '민지' }),
        [API.memberMe]: json({ name: '민지' }),
      };
      vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
        sent.push(String(init?.body ?? ''));
        return (routes[path] ?? json([]))();
      });
      vi.stubGlobal('location', { pathname: '/' });
      vi.stubGlobal('history', { replaceState: () => undefined });
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
      session = useMemberSession('#join/abcdefghijklmnop');
      signinReply = error(401, 'share.signinFailed');
    });
    When('{string}와 비밀번호 {string}로 계정을 만들면', (_, name: string, pw: string) => session.join(name, pw));
    Then('화면은 {string}이고 host에 간 본문에 비밀번호와 복구 비밀번호가 없다', (_, phase: string) => {
      expect(session.step.value.phase).toBe(phase);
      expect(sent.some((b) => b.includes('"acknowledged":true'))).toBe(true);
      expect(sent.join()).not.toContain('secret1');
      expect(sent.join()).not.toContain(session.recovery);
    });
    When('로그아웃하고 비밀번호를 틀리면', async () => {
      await session.signout();
      await session.signin('민지', 'wrong12');
    });
    Then('화면은 {string}이고 알림은 {string}이다', (_, phase: string, notice: string) => {
      expect(session.step.value).toMatchObject({ phase, notice });
    });
    When('host가 3분 잠금으로 답하면', async () => {
      signinReply = error(429, 'share.signinLocked', { retryAt: String(NOW + 180_000) });
      await session.signin('민지', 'wrong12');
    });
    Then('알림은 {string}이고 남은 시간은 3분이다', (_, notice: string) => {
      expect(session.step.value.notice).toBe(notice);
      expect(minutesLeft(session.step.value.retryAt ?? 0, NOW)).toBe(3);
      vi.unstubAllGlobals();
    });
  });
  Scenario('share_005_device_switch 한 기기에서 계정을 바꾸면 앞 계정 열쇠로 열지 않는다', ({ Given, When, Then }) => {
    const key = {} as CryptoKey;
    const as = (owner: string) => ({ wrapSalt: SALT, wrappedKey: owner });
    Given('계정 {string}로 참여해 열쇠가 열린 기기', (_, owner: string) => deviceKey.keep(key, as(owner)));
    When('같은 계정 {string}로 다시 로그인하면', (_, owner: string) => deviceKey.signedIn(as(owner)));
    Then('열쇠는 그대로 열려 있다', async () => expect(await deviceKey.get()).toBe(key));
    When('다른 계정 {string}로 로그인하면', (_, owner: string) => deviceKey.signedIn(as(owner)));
    Then('열쇠는 잠기고 {string}의 감싼 사본을 들고 복구 비밀번호를 기다린다', async () => {
      expect(await deviceKey.get()).toBeUndefined();
      await expect(deviceKey.unlock('RECOVERY0123456789ab')).rejects.toThrow(); // 앞 계정 열쇠 대신 그 계정 사본을 푼다(가짜라 실패)
    });
  });
});
