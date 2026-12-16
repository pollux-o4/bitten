import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { ASSIST_MEMBER_PER_MINUTE, type AssistImage } from '@bitten/contracts';
import { expect } from 'vitest';
import { createAssistService } from './assist.ts';
import type { LlmFactory } from './assist-llm.ts';
import { createMemoryStore } from './store.ts';

// ASSIST-001 참여자 관문의 정본은 features/ASSIST-001.feature. LLM은 늘 닿는 가짜 포트.
const feature = await loadFeature('apps/host/features/ASSIST-001.feature');

const PNG = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
);
const IMAGES: Record<string, AssistImage[]> = {
  '사진 없이': [],
  '기기 사진': [{ kind: 'data', type: 'image/png', bytes: PNG }],
  '방장 갤러리 사진': [{ kind: 'asset', id: 'a1' }],
};
const reason = (p: () => Promise<unknown>) =>
  p().then(
    () => 'ok',
    (e: { code?: string; status?: number }) => e.code ?? e.status,
  );

describeFeature(feature, ({ Background, Scenario, ScenarioOutline }) => {
  const llm: LlmFactory = () => ({ models: async () => ['m1'], chat: async function* () {} });
  let service: ReturnType<typeof createAssistService>;
  let shared = true;
  let blocked = new Set<string>();
  const say = (member: string, images: AssistImage[] = []) =>
    reason(() => service.memberChat({ messages: [{ role: 'user', content: '안녕', images }] }, member));

  Background(({ Given, And }) => {
    Given('방장이 연결 하나로 도우미를 켰다', async () => {
      service = createAssistService({
        store: createMemoryStore(),
        llm,
        now: () => 0,
        readAsset: async () => PNG,
        memberAllowed: (m) => shared && !blocked.has(m),
      });
      await service.createLink({ url: 'http://llm', key: 'sk-secret-key', model: 'm1' });
      await service.update({ enabled: true });
    });
    And('방장이 친구에게 Grub을 열었다', () => {
      shared = true;
      blocked = new Set();
    });
  });

  Scenario('참여자는 켜짐과 모델 이름만 받고 연결 주소·키 표시는 받지 않는다', ({ When, Then }) => {
    let brief: unknown;
    When('참여자가 도우미 상태를 물으면', () => {
      brief = service.memberBrief('m-a');
    });
    Then('켜짐과 모델 이름 {string}만 받는다', (_, model: string) => expect(brief).toEqual({ enabled: true, model }));
  });

  ScenarioOutline('참여자 대화는 기기 사진만 싣고 한도 안에서만 간다', ({ When, Then }, ex) => {
    let got: unknown;
    When('참여자가 <사진>을 실어 대화를 보내면', async () => {
      got = await say('m-a', IMAGES[ex['사진'] as string]);
    });
    Then('결과는 "<결과>"다', () => expect(got).toBe(ex['결과']));
  });

  Scenario('한 사람이 1분 한도를 넘기면 그 사람만 기다린다', ({ Given, When, Then, And }) => {
    let got: unknown;
    Given('참여자 {string}가 1분 한도만큼 보냈다', async (_, who: string) => {
      for (let i = 0; i < ASSIST_MEMBER_PER_MINUTE; i += 1) expect(await say(who)).toBe('ok');
    });
    When('{string}가 한 번 더 보내면', async (_, who: string) => {
      got = await say(who);
    });
    Then('결과는 {string}다', (_, code: string) => expect(got).toBe(code));
    And('{string}는 보낼 수 있다', async (_, who: string) => expect(await say(who)).toBe('ok'));
  });

  ScenarioOutline('친구에게 열지 않았거나 방장 도우미가 꺼지면 참여자에게는 없다', ({ Given, When, Then, And }, ex) => {
    let brief: unknown;
    const block: Record<string, () => Promise<unknown>> = {
      '방장이 친구에게 Grub을 닫았다': async () => {
        shared = false;
      },
      '방장이 도우미를 껐다': () => service.update({ enabled: false }),
      '방장이 그 참여자만 막았다': async () => {
        blocked.add('m-a');
      },
    };
    Given('<막음>', async () => {
      await block[ex['막음'] as string]?.();
    });
    When('참여자가 도우미 상태를 물으면', () => {
      brief = service.memberBrief('m-a');
    });
    Then('꺼짐만 받는다', () => expect(brief).toEqual({ enabled: false }));
    And('대화를 보내면 결과는 "assist.notShared"다', async () => expect(await say('m-a')).toBe('assist.notShared'));
  });

  Scenario('한 사람만 막아도 다른 사람은 그대로 쓴다', ({ Given, Then }) => {
    Given('방장이 {string}만 막았다', (_, who: string) => {
      blocked.add(who);
    });
    Then('{string}는 보낼 수 있다', async (_, who: string) => expect(await say(who)).toBe('ok'));
  });
});
