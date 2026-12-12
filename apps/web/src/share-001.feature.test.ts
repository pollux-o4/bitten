import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, type ErrorCode } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { ApiError } from './lib/api';
import { afterError, type MemberStep, startPhase } from './lib/member-session';
import { useMemberSession } from './lib/use-member-session';

// SHARE-001 참여자 화면 갈래의 정본은 features/SHARE-001.feature.
const feature = await loadFeature('apps/web/features/SHARE-001.feature');
const fail = (code: string) => (code === '없음' ? new TypeError('network') : new ApiError('x', 0, code as ErrorCode));

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let step: MemberStep;

  Scenario('초대 링크로 오면 이름부터 묻는다', ({ Given, When, Then }) => {
    let hash = '';
    Given('주소가 {string}이다', (_, h: string) => {
      hash = h;
    });
    When('참여자 화면을 열면', () => {
      step = { phase: startPhase(hash, false) };
    });
    Then('화면은 {string}이다', (_, p: string) => expect(step.phase).toBe(p));
  });

  Scenario('들어온 적 있는 기기는 바로 들어간다', ({ Given, When, Then }) => {
    let hash = '';
    Given('주소가 {string}이고 이 기기는 들어온 적이 있다', (_, h: string) => {
      hash = h;
    });
    When('참여자 화면을 열면', () => {
      step = { phase: startPhase(hash, true) };
    });
    Then('화면은 {string}이다', (_, p: string) => expect(step.phase).toBe(p));
  });

  ScenarioOutline('host 오류 코드가 다음 화면을 정한다', ({ When, Then }, ex) => {
    When('host가 "<코드>" 오류로 답하면', () => {
      step = afterError('invite', fail(ex.코드 as string));
    });
    Then('화면은 "<화면>"이고 기억은 "<기억>"이다', () => {
      expect(step.phase).toBe(ex.화면);
      expect(step.forget ? '지움' : '유지').toBe(ex.기억);
    });
  });

  Scenario('대기열이 차면 화면은 그대로 두고 알린다', ({ Given, When, Then }) => {
    Given('참여자가 들어와 있다', () => {});
    When('host가 {string} 오류로 답하면', (_, code: string) => {
      step = afterError('in', fail(code));
    });
    Then('화면은 {string}이고 알림은 {string}이다', (_, p: string, n: string) => {
      expect(step.phase).toBe(p);
      expect(step.notice).toBe(n);
    });
  });

  Scenario('이름을 넣으면 들어가고 초대 코드는 주소에 남지 않는다', ({ Given, When, Then }) => {
    let session: ReturnType<typeof useMemberSession>;
    let url = '';
    Given('주소가 {string}이고 host가 참여를 받는다', (_, h: string) => {
      url = `/${h}`;
      const reply: Record<string, unknown> = {
        [API.shareJoin]: { name: '민지' },
        [API.memberMe]: { name: '민지' },
      };
      vi.stubGlobal('fetch', async (p: string) => new Response(JSON.stringify(reply[p] ?? [])));
      vi.stubGlobal('location', { pathname: '/' });
      vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, u: string) => (url = u) });
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
      session = useMemberSession(h);
    });
    When('이름 {string}로 들어가면', (_, n: string) => session.join(n));
    Then('화면은 {string}, 이름은 {string}이고 주소에 초대 코드가 없다', (_, p: string, n: string) => {
      expect(session.step.value.phase).toBe(p);
      expect(session.name.value).toBe(n);
      expect(url).not.toContain('#join');
      vi.unstubAllGlobals();
    });
  });
});
