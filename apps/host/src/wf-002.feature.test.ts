import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ApiGraph, applyValues, clearExamples, inputAt, optionsOf } from '@bitten/domain';
import { expect } from 'vitest';
import { shownPrompt } from './workflow-run.ts';

// WF-002 옵션 사례의 정본은 features/WF-002.feature.
const feature = await loadFeature('apps/host/features/WF-002.feature');
const box = (g: ApiGraph) => inputAt(g, '25.editor_state#/__value__/0') as { x: number; metadata: { text: string } };

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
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

  Scenario('같은 값을 비춰 든 입력은 칸을 만들지 않고 값 넣기에도 그대로다', ({ Given, And, When, Then }) => {
    let next: ApiGraph;
    Given('박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다', given);
    And('last_incoming이 editor_state와 같은 값을 들고 있다', () => {
      const n = graph['25'];
      if (n)
        graph = {
          ...graph,
          '25': { ...n, inputs: { ...n.inputs, last_incoming: structuredClone(n.inputs.editor_state) } },
        };
    });
    When('칸 {string}에 {string}을 넣으면', (_, key: string, v: string) => {
      next = applyValues(graph, { [key]: v });
    });
    Then('last_incoming 칸은 따로 없다', () =>
      expect(optionsOf(graph).filter((o) => o.key.startsWith('25.last_incoming'))).toEqual([]),
    );
    And('last_incoming의 박스 글은 "MOSS" 그대로다', () =>
      expect(inputAt(next, '25.last_incoming#/__value__/0/metadata/text')).toBe('MOSS'),
    );
  });

  Scenario('객체 안 칸 이름은 입력·순번·끝 이름만 쓴다', ({ Given, When, Then }) => {
    let names: Map<string, string>;
    Given('박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다', given);
    When('옵션을 뽑으면', () => {
      names = new Map(optionsOf(graph).map((o) => [o.key, o.input]));
    });
    Then('칸 {string}의 이름은 {string}다', (_, key: string, name: string) => expect(names.get(key)).toBe(name));
  });

  ScenarioOutline('그림 이름은 이번에 보낸 프롬프트가 고정된 글보다 먼저다', ({ Given, When, Then }, ex) => {
    const g: ApiGraph = {
      '25': { class_type: 'CreateBoundingBoxes', inputs: { s: [{ text: 'MOSS' }] } },
      '27': { class_type: 'MOSSImageLayoutPrompt', inputs: { prompt: ex['그래프 값'] } },
    };
    const options = [
      { key: '25.s#/0/text', node: '25', input: 's 1 text', kind: 'text', value: 'MOSS', role: 'prompt' },
      { key: '27.prompt', node: '27', input: 'prompt', kind: 'text', value: ex['그래프 값'], role: 'prompt' },
    ] as const;
    let sent: Record<string, unknown> = {};
    Given('프롬프트 역할 칸이 {string}이다', () => undefined);
    When('{string}을 보내 실행한다', () => {
      sent = ex['보낸 칸'] ? { [ex['보낸 칸']]: ex['그래프 값'] } : {};
    });
    Then('그림 이름은 {string}이다', () => expect(shownPrompt(g, options, sent)).toBe(ex['이름']));
  });

  ScenarioOutline('사용자가 프롬프트를 새로 쓰면 건드리지 않은 예시 박스 글은 비운다', ({ Given, When, Then }, ex) => {
    const g: ApiGraph = {
      '25': { class_type: 'CreateBoundingBoxes', inputs: { s: [{ text: 'MOSS' }] } },
      '27': { class_type: 'MOSSImageLayoutPrompt', inputs: { prompt: 'poster' } },
    };
    const options = [
      { key: '27.prompt', role: 'prompt', value: 'poster' },
      { key: '25.s#/0/text', role: 'prompt', value: 'MOSS' },
    ] as const;
    let out: ApiGraph = g;
    Given(
      '주 프롬프트 {string}의 기본 글이 {string}이고 박스 입력 {string}에 예시 글 {string}가 있다',
      () => undefined,
    );
    When('{string}으로 실행한다', () => {
      const sent = Object.fromEntries(ex['보낸 값'].split(',').map((kv: string) => kv.split('=')));
      out = applyValues(g, clearExamples(g, options, sent));
    });
    Then('박스 입력은 {string}이다', () => {
      const want = { 비움: [], 그대로: [{ text: 'MOSS' }] }[ex['박스'] as '비움' | '그대로'] ?? [{ text: ex['박스'] }];
      expect(out['25']?.inputs.s).toEqual(want);
    });
  });
});
