import type { IncomingMessage } from 'node:http';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, appManifest, memberKeysOf, memberName, roomTag } from '@bitten/contracts';
import { type MemberValues, makesPicture, memberEditable, memberValues } from '@bitten/domain';
import { expect } from 'vitest';
import { HttpError } from './errors.ts';
import { routes } from './routes/index.ts';
import { callerOf, createSharePolicy, MEMBER_COOKIE } from './share.ts';
import { admit } from './share-access.ts';
import { createMemoryStore } from './store.ts';

// SHARE-001 사례의 정본은 features/SHARE-001.feature. HTTP 경계 전체는 share.test.ts(ADR-0016 위협 표).
const feature = await loadFeature('apps/host/features/SHARE-001.feature');
const published = { exposed: ['6.text', '3.seed'], values: { '3.steps': 20 } };
const input: Record<string, string> = {
  공백민지: '  민지 ',
  공백만: '   ',
  '21자': '가'.repeat(21),
  이모지20: '😀'.repeat(20),
  공백K: ' K ',
};

const list = (x: string) => x.split(',').filter(Boolean);
const kindOf = (key: string) => (key.endsWith('image') ? ('image' as const) : ('text' as const));

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got: MemberValues;
  ScenarioOutline('친구가 바꿀 칸은 방장이 친구에게 연 칸뿐이다', ({ Given, When, Then }, ex) => {
    let exposed: string[] = [];
    let keys: string[] = [];
    Given('방장이 바꿀 칸이 {string}이다', (_, k: string) => {
      exposed = list(k);
    });
    When('친구에게 {string}을 열면', () => {
      const chosen = ex['친구 칸'] === '정하지 않음' ? undefined : list(ex['친구 칸'] ?? '');
      const options = exposed.map((key) => ({ key, kind: kindOf(key) }));
      keys = memberEditable(options, memberKeysOf({ exposed, memberExposed: chosen })).map((o) => o.key);
    });
    Then('친구가 바꿀 칸은 {string}다', () => expect(keys).toEqual(list(ex['결과'] ?? '')));
  });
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

  // 라우트를 새로 달고 허용 목록을 빠뜨리면 참여자만 403이 난다(가짜 host·단위 테스트로는 안 보임).
  Scenario('share_001_member_routes 참여자 경로로 만든 라우트는 모두 허용 목록을 통과한다', ({ Given, When, Then }) => {
    let member: { method: string; path: string }[] = [];
    const blocked: string[] = [];
    Given('host가 /api/member/ 아래에 둔 라우트 전부', () => {
      member = routes
        .filter((r) => r.segments[0] === 'api' && r.segments[1] === 'member')
        .map((r) => ({
          method: r.method,
          path: `/${r.segments.map((x) => (x.startsWith(':') ? 'k1' : x)).join('/')}`,
        }));
      expect(member.length).toBeGreaterThan(10);
    });
    When('참여자 세션으로 각각 부르면', () => {
      for (const r of member) {
        try {
          admit({ kind: 'member', member: { id: 'm', createdAt: 0, name: 'm', jobs: [] } }, r.method, r.path);
        } catch (e) {
          if (e instanceof HttpError && e.status === 403) blocked.push(`${r.method} ${r.path}`);
        }
      }
    });
    Then('403으로 막히는 라우트가 없다', () => expect(blocked).toEqual([]));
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

  ScenarioOutline('방 이름표는 영문·숫자 1~3자만 받는다', ({ When, Then }, ex) => {
    let tag: ReturnType<typeof roomTag>;
    When('제공자가 방 이름표 "<입력>"을 넣으면', () => {
      tag = roomTag(input[ex.입력] ?? ex.입력);
    });
    Then('이름표 결과는 "<결과>"다', () =>
      expect(tag).toEqual(ex.결과 === 'invalid' ? { rejected: 'invalid' } : { ok: ex.결과 }),
    );
  });

  Scenario('처음 켜면 무작위 이름표가 생기고 다시 켜도 그대로다', ({ When, Then }) => {
    const share = policy();
    let first: string | undefined;
    When('제공자가 함께 쓰기를 처음 켜면', async () => {
      first = (await share.state()).tag;
    });
    Then('이름표는 영문·숫자 3자이고 껐다 켜도 바뀌지 않는다', async () => {
      expect(first).toMatch(/^[A-Z0-9]{3}$/);
      share.setEnabled(false);
      share.setEnabled(true);
      expect((await share.state()).tag).toBe(first);
    });
  });

  ScenarioOutline('홈 화면 이름은 주인에게 bitten, 그 밖에는 bitten-이름표다', ({ Given, When, Then }, ex) => {
    const share = policy();
    let name = '';
    Given('방 이름표가 {string}다', (_, tag: string) => share.setTag(tag));
    When('"<누구>"가 앱 정보를 받으면', () => {
      const who =
        ex.누구 === 'member'
          ? { kind: 'member' as const, member: {} as never }
          : { kind: ex.누구 as 'owner' | 'guest' };
      name = appManifest(share.homeNameFor(who)).short_name;
    });
    Then('홈 화면 이름은 "<이름>"이다', () => expect(name).toBe(ex.이름));
  });

  ScenarioOutline('그림을 만들지 않는 워크플로는 친구에게 보이지 않는다', ({ Given, Then }, ex) => {
    let shown = false;
    Given('공개한 워크플로의 결과 노드가 {string}이다', (_, type: string) => {
      shown = makesPicture({
        '1': { class_type: 'X', inputs: {} },
        '2': { class_type: type, inputs: { images: ['1', 0] } },
      });
    });
    Then('친구 목록에 {string}', (_, v: string) => expect(shown).toBe(v === '보인다'));
  });
});
