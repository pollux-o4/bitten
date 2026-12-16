import { generateKeyPairSync } from 'node:crypto';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { type ApiGraph, BITTEN_NODE_VERSION, BITTEN_STREAM, withoutDiskOutputs } from '@bitten/domain';
import { expect } from 'vitest';
import { memberBlock } from './member-output.ts';
import { type MemberPublicKey, open, seal } from './seal.ts';

// SHARE-008 사례의 정본은 features/SHARE-008.feature.
const feature = await loadFeature('apps/host/features/SHARE-008.feature');
const keys = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('출력 노드는 디스크에 쓰지 않는 노드로 바뀌고 연결은 그대로다', ({ Given, When, Then }, v) => {
    let graph: ApiGraph = {};
    let got: ApiGraph = {};
    Given('출력 노드가 "<노드>"이고 입력이 "<입력>"인 서버 사본', () => {
      graph = {
        '3': { class_type: 'KSampler', inputs: { seed: 1 } },
        '9': { class_type: v.노드, inputs: { [v.입력]: ['8', 0], filename_prefix: 'x' } },
      };
    });
    When('참여자 실행용으로 바꾸면', () => {
      got = withoutDiskOutputs(graph);
    });
    Then('그 노드는 "<스트림>"이고 입력 연결은 그대로다', () => {
      expect(got['9']).toEqual({ class_type: v.스트림, inputs: { [v.입력]: ['8', 0] } });
      expect(got['3']).toBe(graph['3']);
    });
  });

  ScenarioOutline('친구 실행 판정은 결과 종류와 엔진에 깔린 노드로 정한다', ({ Given, Then }, v) => {
    let got: string | undefined;
    Given('결과 노드가 "<노드>"인 워크플로와 bitten 노드가 "<엔진>"인 엔진', async () => {
      const engine = createFakeComfy('e', {
        missingNodes: v.엔진 === '없음' ? [BITTEN_STREAM] : [],
        nodeVersion: v.엔진 === '옛판' ? '0' : BITTEN_NODE_VERSION,
      });
      got = await memberBlock(engine, { '9': { class_type: v.노드, inputs: {} } });
    });
    Then('친구 실행 판정은 "<판정>"이다', () => expect(got ?? '가능').toBe(v.판정));
  });

  Scenario('봉인한 그림은 참여자 키로만 열린다', ({ Given, When, Then, And }) => {
    const png: Uint8Array = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    let minji = keys();
    let sealed: Uint8Array = new Uint8Array();
    Given('참여자 "민지"의 키쌍', () => {
      minji = keys();
    });
    When('그림을 민지 공개키로 봉인하면', () => {
      sealed = seal(minji.publicKey.export({ format: 'jwk' }) as MemberPublicKey, png);
    });
    Then('민지 개인키로 열면 원래 그림이다', () => expect(new Uint8Array(open(minji.privateKey, sealed))).toEqual(png));
    And('다른 키로 열면 실패한다', () => expect(() => open(keys().privateKey, sealed)).toThrow());
  });
});
