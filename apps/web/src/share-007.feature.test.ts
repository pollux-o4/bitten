import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { deviceKey } from './lib/member-keys';
import { useMemberSession } from './lib/use-member-session';

// SHARE-007 나가기 화면 연결의 정본은 features/SHARE-007.feature. host는 가짜 fetch(경로별 응답).
const feature = await loadFeature('apps/web/features/SHARE-007.feature');
const SALT = 'AAAAAAAAAAAAAAAAAAAAAA';

describeFeature(feature, ({ Scenario }) => {
  Scenario('share_007_leave_screen 그림을 남기고 나가다 비밀번호를 한 번 틀린다', ({ Given, When, Then, And }) => {
    let session: ReturnType<typeof useMemberSession>;
    let leaveReply: () => Response;
    let sent = '';
    const removed: string[] = [];
    Given('{string}로 들어와 있는 기기와 나가기를 받는 가짜 host', (_, name: string) => {
      vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
        if (path === API.memberSalts) return new Response(JSON.stringify({ authSalt: SALT, wrapSalt: SALT }));
        sent = String(init?.body ?? '');
        return leaveReply();
      });
      vi.stubGlobal('localStorage', {
        getItem: () => '1',
        setItem: () => undefined,
        removeItem: (k: string) => removed.push(k),
      });
      session = useMemberSession('');
      session.name.value = name;
      session.step.value = { phase: 'in' };
    });
    When('비밀번호를 틀려 host가 거절하면', async () => {
      leaveReply = () => new Response(JSON.stringify({ code: 'share.signinFailed', message: 'x' }), { status: 401 });
      await session.leave('wrong12', { keepOutcomes: false, keepShared: false });
    });
    Then('화면은 그대로이고 알림은 {string}이다', (_, notice: string) => {
      expect(session.step.value).toEqual({ phase: 'in', notice });
      expect(removed).toEqual([]);
    });
    When('"내 그림 남겨 두기"만 고르고 맞는 비밀번호로 나가면', async () => {
      leaveReply = () => new Response(null, { status: 204 });
      await session.leave('secret1', { keepOutcomes: true, keepShared: false });
    });
    Then('host에 간 본문은 인증값과 keepOutcomes만 참이고 비밀번호 평문이 없다', () => {
      expect(JSON.parse(sent)).toMatchObject({ auth: expect.any(String), keepOutcomes: true, keepShared: false });
      expect(sent).not.toContain('secret1');
    });
    And('이 기기의 들어온 기억을 지우고 알림은 {string}이다', async (_, notice: string) => {
      expect(removed).toHaveLength(1);
      expect(await deviceKey.get()).toBeUndefined(); // 봉인 열쇠도 함께
      expect(session.step.value).toEqual({ phase: 'expired', notice });
      vi.unstubAllGlobals();
    });
  });
});
