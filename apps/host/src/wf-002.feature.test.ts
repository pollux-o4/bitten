import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ApiGraph, applyValues, inputAt, optionsOf } from '@bitten/domain';
import { expect } from 'vitest';

// WF-002 옵션 사례의 정본은 features/WF-002.feature.
const feature = await loadFeature('apps/host/features/WF-002.feature');
const box = (g: ApiGraph) => inputAt(g, '25.editor_state#/__value__/0') as { x: number; metadata: { text: string } };

describeFeature(feature, ({ Scenario }) => {
  let graph: ApiGraph;
  const given = () => {
    graph = {
      '25': {
        class_type: 'CreateBoundingBoxes',
        inputs: { width: 1024, editor_state: { __value__: [{ x: 0, metadata: { type: 'text', text: 'MOSS' } }] } },
      },
    };
  };

  Scenario('객체 값 안의 글·숫자도 칸이 된다', ({ Given, And, When, Then }) => {
    let values: Map<string, unknown>;
    Given('박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다', given);
    And('editor_state는 ComfyUI 전용 편집 칸이다', () => {});
    When('옵션을 뽑으면', () => {
      values = new Map(optionsOf(graph, { except: ['25.editor_state'] }).map((o) => [o.key, o.value]));
    });
    Then('칸 {string}의 값은 {string}다', (_, key: string, v: string) => expect(values.get(key)).toBe(v));
    And('칸 {string}의 값은 {int}이다', (_, key: string, v: number) => expect(values.get(key)).toBe(v));
  });

  Scenario('객체 안 칸에 값을 넣으면 그 자리만 바뀌고 원본은 그대로다', ({ Given, When, Then, And }) => {
    let next: ApiGraph;
    Given('박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다', given);
    When('칸 {string}에 {string}을 넣으면', (_, key: string, v: string) => {
      next = applyValues(graph, { [key]: v });
    });
    Then('새 그래프의 박스 글은 "CAT"이고 박스 위치는 그대로다', () => {
      expect(box(next)).toMatchObject({ x: 0, metadata: { type: 'text', text: 'CAT' } });
    });
    And('원본 그래프의 박스 글은 "MOSS"다', () => expect(box(graph).metadata.text).toBe('MOSS'));
  });
});
