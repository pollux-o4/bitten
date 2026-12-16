import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, type EngineDto, type ErrorCode, type MemberBlock } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { type ShareResult, shareOrCopy } from './lib/clipboard';
import { keepOrPick, needsPicker } from './lib/engine-choice';
import { ApiError } from './lib/http';
import {
  afterError,
  inlineRunError,
  type MemberStep,
  reopenAsMember,
  screenOf,
  startPhase,
} from './lib/member-session';
import { inviteCodeFrom } from './lib/share-api';
import { rowState } from './lib/share-rows';
import { type TagField, tagField, tagSavedMessage } from './lib/share-tag';
import { useMemberSession } from './lib/use-member-session';

// SHARE-001 참여자 화면 갈래의 정본은 features/SHARE-001.feature.
const feature = await loadFeature('apps/web/features/SHARE-001.feature');
const fail = (code: string) => (code === '없음' ? new TypeError('network') : new ApiError('x', 0, code as ErrorCode));

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let step: MemberStep;

  ScenarioOutline('주소와 이 기기 기억이 첫 화면을 정한다', ({ Given, When, Then }, ex) => {
    Given('주소가 "<주소>"이고 이 기기는 들어온 적이 "<기억>"', () => {});
    When('참여자 화면을 열면', () => {
      step = { phase: startPhase(ex.주소 as string, ex.기억 === '있다') };
    });
    Then('화면은 "<화면>"이고 그리는 칸은 "<칸>"이다', () => {
      expect(step.phase).toBe(ex.화면);
      expect(screenOf(step.phase)).toBe(ex.칸);
    });
  });

  ScenarioOutline('환영 화면에 붙여넣은 글에서 초대 코드를 찾는다', ({ When, Then }, ex) => {
    let found: string | undefined;
    When('환영 화면에 "<글>"을 붙여넣으면', () => {
      found = inviteCodeFrom(ex.글 as string);
    });
    Then('초대 코드는 "<코드>"이다', () => expect(found ?? '없음').toBe(ex.코드));
  });

  ScenarioOutline(
    '방장 화면이 참여자에게 열리면 연결 끊김 대신 참여자 화면으로 다시 연다',
    ({ Given, When, Then }, ex) => {
      let reopen: ReturnType<typeof reopenAsMember>;
      Given('방장 화면이 열렸다', () => {});
      When('host가 "<코드>" 오류로 답하면', () => {
        reopen = reopenAsMember(fail(ex.코드 as string));
      });
      Then('이 기기는 "<화면>"으로 다시 열린다', () => expect(reopen ?? 'stay').toBe(ex.화면));
    },
  );

  ScenarioOutline('host 오류 코드가 다음 화면을 정한다', ({ When, Then }, ex) => {
    When('host가 "<코드>" 오류로 답하면', () => {
      step = afterError('invite', fail(ex.코드 as string));
    });
    Then('화면은 "<화면>"이고 기억은 "<기억>"이다', () => {
      expect(step.phase).toBe(ex.화면);
      expect(step.forget ? '지움' : '유지').toBe(ex.기억);
    });
  });

  ScenarioOutline('만료 화면에서 새 링크를 부탁한다', ({ Given, When, Then }, ex) => {
    let got: ShareResult;
    Given('이 기기의 공유 시트는 "<시트>"이다', () => {
      const sheet = ex.시트 as string;
      vi.stubGlobal('navigator', {
        share:
          sheet === '없음'
            ? undefined
            : vi.fn(() => (sheet === '닫음' ? Promise.reject(new Error('abort')) : Promise.resolve())),
        clipboard: { writeText: vi.fn(() => Promise.resolve()) },
      });
    });
    When('새 링크 부탁하기를 누르면', async () => {
      got = await shareOrCopy('새 링크 부탁');
      vi.unstubAllGlobals();
    });
    Then('결과는 "<결과>"이다', () => expect(got).toBe(ex.결과));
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

  ScenarioOutline('만들기 실패는 입력 문제면 그 자리에, PC 문제면 화면으로', ({ When, Then }, vars) => {
    let inline: string | undefined;
    When('만들기가 {string} 오류로 실패하면', () => {
      inline = inlineRunError(fail(vars.코드 as string));
    });
    Then('만들기 자리 알림은 {string}이다', () => {
      expect(inline !== undefined).toBe(vars.자리 === '있음');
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
    When('이름 {string}로 들어가면', (_, n: string) => session.join(n, 'secret1'));
    Then('화면은 {string}, 이름은 {string}이고 주소에 초대 코드가 없다', (_, p: string, n: string) => {
      expect(session.step.value.phase).toBe(p);
      expect(session.name.value).toBe(n);
      expect(url).not.toContain('#join');
      vi.unstubAllGlobals();
    });
  });

  ScenarioOutline('방 이름표 칸은 입력마다 미리보기·오류·바꾸기 가능 여부를 정한다', ({ Given, When, Then }, ex) => {
    let saved = '';
    let field: TagField;
    Given('저장된 방 이름표가 {string}다', (_, tag: string) => {
      saved = tag;
    });
    When('제공자가 이름표 칸에 "<입력>"을 넣으면', () => {
      field = tagField(ex.입력 === '빈칸' ? '' : ex.입력, saved);
    });
    Then('미리보기는 "<미리보기>", 오류는 "<오류>", 바꾸기는 "<바꾸기>"다', () =>
      expect([field.preview, field.invalid, !!field.next]).toEqual([
        ex.미리보기,
        ex.오류 === '있음',
        ex.바꾸기 === '가능',
      ]),
    );
  });

  Scenario('이름표를 바꾸면 새 이름과 이미 설치한 친구 안내를 알린다', ({ When, Then }) => {
    let message = '';
    When('제공자가 이름표를 {string}로 바꾸면', (_, tag: string) => {
      message = tagSavedMessage(tag);
    });
    Then('알림에 새 이름 {string}와 다시 설치 안내가 담긴다', (_, name: string) => {
      expect(message).toContain(name);
      expect(message).toContain('다시 설치');
    });
  });

  ScenarioOutline('방장과 참여자는 같은 규칙으로 만들 엔진을 고른다', ({ Given, When, Then }, ex) => {
    let engines: EngineDto[] = [];
    let picked: string | undefined;
    Given('엔진이 "<엔진>"이고 고른 것은 "<고른것>"이다', () => {
      engines = (ex.엔진 as string).split(',').map((s) => {
        const [id = '', state, queue] = s.split(':');
        return { id, label: id, state: state as EngineDto['state'], queue: Number(queue) };
      });
    });
    When('엔진 목록이 바뀌면', () => {
      picked = keepOrPick(engines, ex.고른것 === '없음' ? undefined : ex.고른것);
    });
    Then('만들 엔진은 "<결과>"이고 고르기 칸은 "<칸>"이다', () => {
      expect(picked ?? '없음').toBe(ex.결과);
      expect(needsPicker(engines) ? '보임' : '숨김').toBe(ex.칸);
    });
  });

  ScenarioOutline(
    '친구가 실행할 수 없는 워크플로는 공개 목록에서 까닭을 보이고 새로 공개할 수 없다',
    ({ Given, Then }, ex) => {
      let got: ReturnType<typeof rowState>;
      Given('친구 실행 판정이 {string}이고 지금 {string} 상태다', () => {
        const block = ex['판정'] === '가능' ? undefined : (ex['판정'] as MemberBlock);
        got = rowState({ id: 'a', name: 'a', shared: ex['공개'] === '공개', block });
      });
      Then('줄 설명은 {string}이고 누를 수 {string}', () =>
        expect(got).toEqual({ meta: ex['설명'], disabled: ex['누름'] === '없다' }),
      );
    },
  );
});
