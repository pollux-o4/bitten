import type { IncomingMessage } from 'node:http';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, appManifest, memberName, roomTag } from '@bitten/contracts';
import { type ApiGraph, type MemberValues, memberValues, promptShadows } from '@bitten/domain';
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
  공백K: ' K ',
};

// 박스 배치형(MOSS): 박스 설명 → 배치 프롬프트 노드. 일반형: 로더 → 텍스트 인코더.
const layout: ApiGraph = {
  '25': { class_type: 'CreateBoundingBoxes', inputs: { width: 1024, boxes: [{ x: 0, metadata: { text: 'knight' } }] } },
  '27': { class_type: 'MOSSImageLayoutPrompt', inputs: { prompt: 'knight', bboxes: ['25', 0] } },
};
const plain: ApiGraph = {
  '4': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen.safetensors', type: 'moss_image' } },
  '6': { class_type: 'CLIPTextEncode', inputs: { text: 'cat', clip: ['4', 0] } },
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let got: MemberValues;
  let shadows: string[];
  Scenario('참여자 프롬프트가 결과 주제를 정한다', ({ Given, When, Then }) => {
    Given('제공자가 박스 배치 설명을 고정한 채 배치 프롬프트만 공개했다', () => {});
    When('참여자 실행 조건을 판정하면', () => {
      shadows = promptShadows(layout, ['27.prompt']);
    });
    Then('공개하지 않은 박스 배치 설명이 가로막는 칸으로 돌아온다', () => expect(shadows).toEqual(['25.boxes']));
  });
  Scenario('모델 연결 상류의 값은 프롬프트를 가로막지 않는다', ({ Given, When, Then }) => {
    Given('제공자가 일반 텍스트 인코더의 프롬프트만 공개했다', () => {});
    When('참여자 실행 조건을 판정하면', () => {
      shadows = promptShadows(plain, ['6.text']);
    });
    Then('가로막는 칸이 없다', () => expect(shadows).toEqual([]));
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
});
