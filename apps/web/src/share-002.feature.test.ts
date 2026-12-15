import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { isManual, type Reach, reachFor, stepStates, type Trust } from './lib/share-reach';

// SHARE-002 사례의 정본은 features/SHARE-002.feature.
const feature = await loadFeature('apps/web/features/SHARE-002.feature');
const yes = (b: boolean) => (b ? '가능' : '없음');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let ip: string | undefined;
  let reach: Reach;
  const given = (Given: (s: string, f: (_: unknown, v: string) => void) => void) =>
    Given('이 PC의 tailnet 주소가 {string}이다', (_, v) => {
      ip = v;
    });
  const pick = (t: Trust | undefined) => {
    reach = reachFor(t, ip);
  };
  const expectInviteRule = (invite: string, rule: string) => {
    expect(yes(reach.invite)).toBe(invite);
    expect(reach.acl ? '있음' : '없음').toBe(rule);
  };

  ScenarioOutline('믿음 수준이 초대와 접근 규칙을 정한다', ({ Given, When, Then }, ex) => {
    given(Given);
    When('믿음 수준 "<수준>"을 고르면', () => pick(ex.수준 as Trust));
    Then('초대는 "<초대>", 접근 규칙은 "<규칙>"이다', () => expectInviteRule(ex.초대, ex.규칙));
  });

  Scenario('고르기 전에는 초대할 수 없다', ({ Given, When, Then }) => {
    given(Given);
    When('믿음 수준을 고르지 않으면', () => pick(undefined));
    Then('초대는 {string}, 접근 규칙은 {string}이다', (_, i: string, r: string) => expectInviteRule(i, r));
  });

  Scenario('모르는 사람 규칙은 이 PC의 bitten 전용 포트만 공유받은 사람에게 연다', ({ Given, When, Then }) => {
    given(Given);
    When('믿음 수준 {string}를 고르면', (_, t: string) => pick(t as Trust));
    Then('공유받은 사람은 {string}에만 닿고 내 기기 규칙은 그대로다', (_, dst: string) => {
      const acls = JSON.parse(reach.acl ?? '{}').acls as { src: string[]; dst: string[] }[];
      expect(acls).toEqual([
        { action: 'accept', src: ['autogroup:member'], dst: ['*:*'] },
        { action: 'accept', src: ['autogroup:shared'], dst: [dst] },
      ]);
    });
  });

  Scenario('주소를 모르면 규칙 대신 연결 안내를 보인다', ({ Given, When, Then }) => {
    Given('이 PC의 tailnet 주소를 모른다', () => {
      ip = undefined;
    });
    When('믿음 수준 {string}를 고르면', (_, t: string) => pick(t as Trust));
    Then('초대는 {string}, 접근 규칙은 {string}이다', (_, i: string, r: string) => {
      expectInviteRule(i, r);
      expect(reach.steps).toContain('share.reach.needTailscale');
    });
  });

  ScenarioOutline('안내 단계는 확인된 사실로만 끝남 표시가 된다', ({ Given, When, Then }, ex) => {
    let invited = false;
    given(Given);
    let acked = new Set<string>();
    When('믿음 수준 "stranger"를 고르고 사람이 할 단계를 "<확인>", 초대 링크를 "<링크>"', () => {
      pick('stranger');
      invited = ex.링크 === '만들었다';
      acked = new Set(ex.확인 === '했다' ? reach.steps.filter(isManual) : []);
    });
    Then('단계 상태는 "<상태>"다', () => {
      expect(stepStates(reach.steps, { invited, linked: false, acked }).join(',')).toBe(ex.상태);
    });
  });

  Scenario('기기 공유 링크를 저장하면 공유 단계가 끝난다', ({ Given, When, Then }) => {
    given(Given);
    When('믿음 수준 "stranger"를 고르고 기기 공유 링크를 저장하면', () => pick('stranger'));
    Then('단계 상태는 {string}다', (_, want: string) => {
      expect(stepStates(reach.steps, { invited: false, linked: true, acked: new Set() }).join(',')).toBe(want);
    });
  });
});
