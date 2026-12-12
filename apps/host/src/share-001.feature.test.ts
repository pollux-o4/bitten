import type { IncomingMessage } from 'node:http';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, memberName } from '@bitten/contracts';
import { type MemberValues, memberValues } from '@bitten/domain';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { callerOf, createSharePolicy, MEMBER_COOKIE } from './share.ts';
import { createMemoryStore } from './store.ts';

// SHARE-001 사례의 정본은 features/SHARE-001.feature. HTTP 경계 전체는 share.test.ts(ADR-0016 위협 표).
const feature = await loadFeature('apps/host/features/SHARE-001.feature');
const published = { exposed: ['6.text', '3.seed'], values: { '3.steps': 20 } };
const input: Record<string, string> = {
  공백민지: '  민지 ',
  공백만: '   ',
  '21자': '가'.repeat(21),
  이모지20: '😀'.repeat(20),
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got: MemberValues;
  Scenario('참여자는 공개된 바꿀 값만 보낸다', ({ Given, When, Then }) => {
    Given('제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다', () => {});
    When('참여자가 프롬프트만 보내면', () => {
      got = memberValues(published, { '6.text': '고양이' });
    });
    Then('프롬프트와 제공자 고정값이 함께 실린다', () =>
      expect(got).toEqual({ ok: { '3.steps': 20, '6.text': '고양이' } }),
    );
  });

  ScenarioOutline('공개하지 않은 키가 하나라도 섞이면 통째로 거절한다', ({ Given, When, Then }, ex) => {
    Given('제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다', () => {});
    When('참여자가 "<키>"를 섞어 보내면', () => {
      got = memberValues(published, { '6.text': 'a', [ex.키]: 1 });
    });
    Then('그 키만 거절 사유로 돌아온다', () => expect(got).toEqual({ rejected: [ex.키] }));
  });

  ScenarioOutline('참여는 이름 하나만 묻는다', ({ When, Then }, ex) => {
    let name: ReturnType<typeof memberName>;
    When('참여자가 이름 "<입력>"을 넣으면', () => {
      name = memberName(input[ex.입력] ?? ex.입력);
    });
    Then('결과는 "<결과>"다', () => {
      const want =
        ex.결과 === '20글자'
          ? { ok: input.이모지20 }
          : ex.결과 in { empty: 1, long: 1 }
            ? { rejected: ex.결과 }
            : { ok: ex.결과 };
      expect(name).toEqual(want);
    });
  });

  const policy = () => {
    const p = createSharePolicy({
      store: createMemoryStore(),
      now: () => 1,
      remote: async () => ({ tailscale: 'running' }),
      cancel: async () => undefined,
    });
    p.setEnabled(true);
    return p;
  };
  const statusOf = async (p: Promise<unknown> | (() => unknown)) => {
    try {
      await (typeof p === 'function' ? p() : p);
      return 200;
    } catch (e) {
      return e instanceof HttpError ? e.status : 500;
    }
  };

  Scenario('초대 링크는 한 번만 쓸 수 있다', ({ Given, When, Then }) => {
    const share = policy();
    let code = '';
    let got: number[] = [];
    Given('제공자가 초대 링크를 하나 만들었다', async () => {
      code = (await share.invite()).code;
    });
    When('두 사람이 같은 링크로 들어오면', async () => {
      got = await Promise.all(['가', '나'].map((name, i) => statusOf(share.join({ code, name }, `o${i}`))));
    });
    Then('먼저 온 사람만 들어가고 다른 사람은 "409"를 받는다', () => expect(got).toEqual([200, 409]));
  });

  Scenario('내보낸 참여자의 세션은 더 이상 쓸 수 없다', ({ Given, When, Then }) => {
    const share = policy();
    let req = {} as IncomingMessage;
    let id = '';
    Given('참여자 한 명이 들어와 있다', async () => {
      const { member, session } = await share.join({ code: (await share.invite()).code, name: '민지' }, 'o');
      id = member.id;
      req = { headers: { cookie: `${MEMBER_COOKIE}=${session}` } } as IncomingMessage;
      expect((await share.identify(req)).kind).toBe('member');
    });
    When('제공자가 그 사람을 내보내면', () => share.kick(id));
    Then('그 세션의 다음 요청은 "401"이다', async () => expect(await statusOf(() => share.identify(req))).toBe(401));
  });

  ScenarioOutline('참여자 쿠키가 없으면 이 PC 주인인지 tailnet 로그인으로 가린다', ({ Given, When, Then }, ex) => {
    let owner = '';
    let kind = '';
    Given('이 PC의 tailnet 로그인이 {string}이다', (_, o: string) => {
      owner = o;
    });
    When('"<주소>"로 로그인 머리글 "<로그인>"을 달고 오면', () => {
      const login = ex.로그인 === '없음' ? {} : { 'tailscale-user-login': ex.로그인 };
      kind = callerOf({ host: ex.주소, ...login }, owner);
    });
    Then('판정은 "<판정>"이다', () => expect(kind).toBe(ex.판정));
  });

  Scenario('손님은 초대 참여만 할 수 있다', ({ Given, When, Then }) => {
    const share = policy();
    let status = 0;
    Given('참여자 쿠키도 주인 로그인도 없는 요청이다', () => {});
    When('설정을 읽으려 하면', async () => {
      status = await statusOf(() => share.admit({ kind: 'guest' }, 'GET', API.share));
    });
    Then('응답은 {string}이고 초대 참여 경로는 열려 있다', (_, s: string) => {
      expect(String(status)).toBe(s);
      expect(() => share.admit({ kind: 'guest' }, 'POST', API.shareJoin)).not.toThrow();
    });
  });
});
