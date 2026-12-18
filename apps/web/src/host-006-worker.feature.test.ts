import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type EngineDto, encodeWorkerCode } from '@bitten/contracts';
import { expect } from 'vitest';
import { type DraftResult, draftRequest, type EngineDraft, emptyDraft, fillFromCode } from './lib/engine-draft.ts';
import { runEngines } from './lib/run-engines.ts';
import { type SessionAlert, sessionAlert, workerSessionFact } from './lib/session-alert.ts';

const feature = await loadFeature('apps/web/features/HOST-006-worker.feature');

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const CODE = encodeWorkerCode({ url: 'https://w1.example.dev/', token: 'tok-123', endsAt: NOW + 90 * MIN });
const worker = (endsAt: number): EngineDto => ({
  id: 'w',
  label: 'Colab',
  role: 'worker',
  endsAt,
  state: 'up',
  queue: 0,
});

describeFeature(feature, ({ Scenario }) => {
  Scenario('일꾼 코드를 붙여넣으면 주소·토큰·세션 끝이 채워지고 일꾼이 골라진다', ({ Given, When, Then }) => {
    let draft: EngineDraft | undefined = emptyDraft();
    Given('내 엔진으로 고른 빈 엔진 추가 칸이 있다', () => {
      expect(draft?.role).toBe('main');
    });
    When('Colab 노트북이 낸 일꾼 코드를 붙여넣으면', () => {
      draft = draft && fillFromCode(draft, `  ${CODE}\n`, 'Colab 일꾼');
    });
    Then('주소와 토큰과 세션 끝이 채워지고 역할은 일꾼이다', () => {
      expect(draft).toEqual({
        role: 'worker',
        name: 'Colab 일꾼',
        url: 'https://w1.example.dev',
        token: 'tok-123',
        endsAt: NOW + 90 * MIN,
      });
    });
  });

  Scenario('틀린 코드는 칸을 바꾸지 않고 고칠 곳을 알린다', ({ Given, When, Then }) => {
    const draft = emptyDraft({ name: '작업실' });
    let next: EngineDraft | undefined;
    Given('이름을 적어 둔 엔진 추가 칸이 있다', () => {
      expect(draft.name).toBe('작업실');
    });
    When('잘린 일꾼 코드를 붙여넣으면', () => {
      next = fillFromCode(draft, CODE.slice(0, 12), 'Colab 일꾼');
    });
    Then('적어 둔 값은 그대로이고 코드 확인 안내가 뜬다', () => {
      expect(next).toBeUndefined(); // 화면은 undefined를 받으면 칸을 두고 codeInvalid를 띄운다
      expect(draft).toEqual(emptyDraft({ name: '작업실' }));
    });
  });

  Scenario('일꾼 등록 요청에만 역할·토큰·세션 끝이 실린다', ({ Given, When, Then }) => {
    let filled: EngineDraft = emptyDraft();
    let main: EngineDraft = emptyDraft();
    let reqs: DraftResult[] = [];
    Given('코드로 채운 일꾼 칸과 내 엔진 칸이 있다', () => {
      filled = fillFromCode(emptyDraft({ name: 'Colab' }), CODE, 'x') ?? filled;
      main = { ...filled, role: 'main', name: '책상 PC', url: '127.0.0.1:8188' }; // 일꾼에서 되돌려도 토큰이 새지 않아야 한다
    });
    When('각각 등록 요청을 만들면', () => {
      reqs = [draftRequest(filled), draftRequest(main), draftRequest({ ...filled, token: ' ' })];
    });
    Then('일꾼 요청에는 역할·토큰·세션 끝이 있고 내 엔진 요청에는 토큰이 없다', () => {
      expect(reqs).toEqual([
        {
          ok: true,
          req: {
            label: 'Colab',
            url: 'https://w1.example.dev',
            role: 'worker',
            token: 'tok-123',
            endsAt: NOW + 90 * MIN,
          },
        },
        { ok: true, req: { label: '책상 PC', url: 'http://127.0.0.1:8188' } },
        { ok: false, problem: 'settings.engine.tokenRequired' },
      ]);
    });
  });

  Scenario('15분 안에 꺼질 일꾼은 상단 알림 한 줄로 알린다', ({ Given, When, Then }) => {
    let alert: SessionAlert | undefined;
    const engines = [worker(NOW + 10 * MIN), { ...worker(NOW + 5 * MIN), id: 'main', role: 'main' as const }];
    Given('1시간 남은 호스트 세션과 10분 남은 Colab 일꾼이 있다', () => {
      expect(engines).toHaveLength(2);
    });
    When('상단 알림을 고르면', () => {
      alert = sessionAlert({ session: { kind: 'colab', endsAt: NOW + 60 * MIN }, engines }, NOW);
    });
    Then('일꾼이 10분 뒤 꺼진다는 알림 하나만 고른다', () => {
      expect(alert).toEqual({ who: 'worker', phase: 'ending', minutes: 10 });
      expect(sessionAlert({ engines: [worker(NOW + 16 * MIN)] }, NOW)).toBeUndefined();
    });
  });

  Scenario('세션이 지난 일꾼은 끝남으로 보인다', ({ Given, When, Then }) => {
    const engine = worker(NOW - 1_000);
    let seen: (string | undefined)[] = [];
    Given('세션 끝이 지난 Colab 일꾼이 있다', () => {
      expect(engine.role).toBe('worker');
    });
    When('상단 알림과 자원 사실 줄을 고르면', () => {
      seen = [sessionAlert({ engines: [engine] }, NOW)?.phase, workerSessionFact(engine, NOW)?.phase];
    });
    Then('둘 다 끝남으로 보인다', () => {
      expect(seen).toEqual(['ended', 'ended']);
    });
  });

  Scenario('일꾼은 실행 엔진 고르기와 기본 엔진에 나오지 않는다', ({ Given, When, Then }) => {
    const main = (id: string): EngineDto => ({ id, label: id, state: 'up', queue: 0 });
    let all: EngineDto[] = [];
    let picked: readonly EngineDto[] = [];
    Given('내 엔진 둘과 Colab 일꾼 하나가 있다', () => {
      all = [main('a'), worker(NOW + MIN), main('b')];
    });
    When('실행 엔진 후보를 고르면', () => {
      picked = runEngines(all);
    });
    Then('내 엔진 둘만 후보이고 자원 목록에는 셋 다 있다', () => {
      expect(picked.map((e) => e.id)).toEqual(['a', 'b']);
      expect(all).toHaveLength(3);
    });
  });
});
