import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { WorkflowDetailDto } from '@bitten/contracts';
import { isSecretInput } from '@bitten/domain';
import { expect } from 'vitest';
import { redactDetail, withoutSecrets } from './workflow-secret.ts';

const feature = await loadFeature('apps/host/features/SEC-001.feature');

const pairs = (s: string) => Object.fromEntries(s.split(',').map((p) => p.split('=') as [string, string]));

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('sec_001_name 입력 이름으로 비밀 칸을 가른다', ({ When, Then }, ex) => {
    let got = false;
    When('입력 이름 "<이름>"을 판정하면', () => {
      got = isSecretInput(ex['이름']);
    });
    Then('비밀 칸 여부는 "<비밀>"이다', () => {
      expect(got).toBe(ex['비밀'] === '예');
    });
  });

  Scenario('sec_001_detail 상세 응답은 비밀 칸 값을 비우고 상태만 싣는다', ({ Given, When, Then, And }) => {
    let detail: WorkflowDetailDto;
    Given('노드 3의 api_key가 "sk-123"이고 text가 "cat"인 워크플로 상세가 있다', () => {
      const opt = (input: string, value: string) =>
        ({ key: `3.${input}`, node: '3', input, type: 'Api', kind: 'text', value, role: 'etc' }) as const;
      detail = {
        id: 'a:x.json',
        name: 'x',
        engine: 'a',
        path: 'x.json',
        modified: 1,
        nodes: 1,
        notes: [],
        groups: [],
        options: [opt('api_key', 'sk-123'), opt('text', 'cat')],
        layout: {
          nodes: [
            {
              id: '3',
              type: 'Api',
              title: 'Api',
              x: 0,
              y: 0,
              w: 1,
              h: 1,
              mode: 0,
              widgets: [{ name: 'api_key', value: 'sk-123' }],
            },
          ],
          links: [],
          groups: [],
        },
        graph: { '3': { class_type: 'Api', inputs: { api_key: 'sk-123', text: 'cat' } } },
      };
    });
    When('상세를 가리면', () => {
      detail = redactDetail(detail);
    });
    Then('옵션 "3.api_key"의 값은 ""이고 상태는 "set"이다', () => {
      expect(detail.options[0]).toMatchObject({ value: '', secret: 'set' });
    });
    And('지도 위젯 api_key의 값은 ""이고 상태는 "set"이다', () => {
      expect(detail.layout?.nodes[0]?.widgets?.[0]).toMatchObject({ value: '', secret: 'set' });
    });
    And('그래프의 api_key는 ""이다', () => {
      expect(detail.graph['3']).toMatchObject({ inputs: { api_key: '' } });
    });
    And('옵션 "3.text"의 값은 "cat" 그대로다', () => {
      expect(detail.options[1]).toEqual(expect.objectContaining({ value: 'cat' }));
      expect(detail.options[1]).not.toHaveProperty('secret');
    });
  });

  Scenario('sec_001_values 기록·확장 결과 값에서는 비밀 칸이 빠진다', ({ Given, When, Then }) => {
    let sent: Record<string, unknown> = {};
    let kept: Record<string, unknown> = {};
    Given('보낸 값이 "3.api_key=sk-new,3.text=dog"이다', () => {
      sent = pairs('3.api_key=sk-new,3.text=dog');
    });
    When('기록용 값을 만들면', () => {
      kept = withoutSecrets(sent);
    });
    Then('값은 "3.text=dog"만 남는다', () => {
      expect(kept).toEqual(pairs('3.text=dog'));
    });
  });
});
