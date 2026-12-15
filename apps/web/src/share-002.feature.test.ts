import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { deviceLink } from '@bitten/contracts';
import { expect } from 'vitest';
import { editField } from './lib/field-check';
import { inviteOrigin } from './lib/share-api';
import { inviteMessage, inviteSteps } from './lib/share-invite';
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

  ScenarioOutline('초대는 손님이 따라 할 순서대로 링크를 담는다', ({ Given, When, Then }, ex) => {
    let links = { join: 'https://pc.ts.net:41873/join#c' } as { join: string; device?: string };
    let ids = '';
    let lines = 0;
    Given('참여 링크가 있고 기기 공유 링크는 {string}다', () => {
      if (ex['기기'] !== '없음') links = { ...links, device: ex['기기'] ?? '' };
    });
    When('초대를 만들면', () => {
      ids = inviteSteps(links)
        .map((s) => s.id)
        .join(',');
      lines = inviteMessage(links).split('\n').length;
    });
    Then('초대 칸은 {string}이고 한 번에 복사는 {string}줄이다', () => {
      expect(ids).toBe(ex['칸']);
      expect(String(lines)).toBe(ex['줄 수']);
    });
  });

  ScenarioOutline('기기 공유 링크 칸은 Tailscale 링크만 저장한다', ({ When, Then }, ex) => {
    let edit = { invalid: false } as { invalid: boolean; next?: string };
    When('기기 공유 링크 칸에 {string}을 넣으면', () => {
      edit = editField(ex['입력'] ?? '', undefined, deviceLink);
    });
    Then('저장 가능은 {string}이고 오류 표시는 {string}다', () => {
      expect(edit.next ? '예' : '아니오').toBe(ex['저장']);
      expect(edit.invalid ? '예' : '아니오').toBe(ex['오류']);
    });
  });

  ScenarioOutline('참여 링크는 받는 사람이 열 수 있는 주소로만 만든다', ({ Given, When, Then }, ex) => {
    const some = (v: string | undefined) => (v === '없음' ? undefined : v);
    let origin: string | undefined;
    Given('host가 연 tailnet 주소는 "<tailnet>"이고 이 화면 주소는 "<화면>"이다', () => {});
    When('참여 링크 주소를 정하면', () => {
      origin = inviteOrigin(some(ex.tailnet), new URL(ex['화면'] as string));
    });
    Then('링크 앞 주소는 "<링크>"다', () => expect(origin ?? '없음').toBe(ex['링크']));
  });
});
