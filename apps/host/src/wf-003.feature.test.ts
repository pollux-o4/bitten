import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { FrontendReader } from '@bitten/comfy';
import { applyWidgetValues, type WorkflowReading } from '@bitten/domain';
import { expect } from 'vitest';
import { createMemoryStore } from './store.ts';
import { cachedReader } from './workflow-reading.ts';

const feature = await loadFeature('apps/host/features/WF-003.feature');
const IN_PAGE = readFileSync(new URL('../../../packages/comfy/src/frontend/in-page.js', import.meta.url), 'utf8');

interface BittenPageApi {
  read(workflow: unknown, values: Record<string, unknown>): Promise<string>;
  widgetValues(workflow: unknown, values: Record<string, unknown>): Promise<string>;
}

function loadInPage(app: unknown, registeredTypes: Record<string, unknown> = { CLIPLoader: {}, KSampler: {} }) {
  const win = { app, LiteGraph: { registered_node_types: registeredTypes } };
  const ctx = { window: win, setTimeout };
  return runInNewContext(`${IN_PAGE}; bittenPage`, ctx) as BittenPageApi;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    '서브그래프 상자에서 바꾼 승격 위젯 기본값은 상자와 안쪽 정의 노드 모두에 저장된다',
    ({ Given, When, Then, And }) => {
      let raw: {
        nodes: { id: number; type: string; widgets_values: unknown[] }[];
        definitions: { subgraphs: { id: string; nodes: { id: number; type: string; widgets_values: unknown[] }[] }[] };
      };
      let serialized: Record<string, unknown[]>;
      let saved: typeof raw;

      Given('상자 노드 57이 안쪽 노드 27의 clip_name 위젯을 승격해 보여 주는 워크플로가 있다', () => {
        raw = {
          nodes: [{ id: 57, type: 'sub-h3', widgets_values: ['old_clip.safetensors'] }],
          definitions: {
            subgraphs: [
              {
                id: 'sub-h3',
                nodes: [{ id: 27, type: 'CLIPLoader', widgets_values: ['old_clip.safetensors', 'sd3'] }],
              },
            ],
          },
        };
      });

      When('{string} 값을 {string}로 바꾸어 직렬화하고 적용하면', async (_, key: string, nextVal: string) => {
        const innerWidget = { name: 'clip_name', type: 'combo', value: 'old_clip.safetensors' };
        const innerNode = {
          id: 27,
          type: 'CLIPLoader',
          inputs: [{ name: 'clip_name', widget: { name: 'clip_name' } }],
          widgets: [innerWidget],
          serialize: () => ({ widgets_values: [innerWidget.value, 'sd3'] }),
        };
        // ComfyUI 상자 위젯은 자기 값을 widgets_values에 따로 저장하고, 불러올 때 안쪽 값을 덮는다.
        const boxWidget = { name: 'clip_name', type: 'combo', value: 'old_clip.safetensors' };
        const subgraph = {
          nodes: [innerNode],
          inputs: [{ linkIds: [1] }],
          links: new Map([[1, { target_id: 27, target_slot: 0 }]]),
          getNodeById: (id: number) => (id === 27 ? innerNode : undefined),
        };
        const boxNode = {
          id: 57,
          type: 'sub-h3',
          subgraph,
          inputs: [{ name: 'clip_name', widget: { name: 'clip_name' } }],
          widgets: [boxWidget],
          serialize: () => ({ widgets_values: [boxWidget.value] }),
        };
        const graph = { nodes: [boxNode] };
        const app = {
          graph,
          rootGraph: graph,
          loadGraphData: async () => {},
        };
        const page = loadInPage(app);
        serialized = JSON.parse(await page.widgetValues(raw, { [key]: nextVal })) as Record<string, unknown[]>;
        saved = applyWidgetValues(raw, serialized) as typeof raw;
      });

      Then('직렬화 결과는 상자 {string}과 안쪽 노드 {string} 경로로 나온다', (_, boxId: string, innerPath: string) => {
        expect(serialized[boxId]).toEqual(['p-h3-image_text_encoder_int8.safetensors']);
        expect(serialized[innerPath]).toEqual(['p-h3-image_text_encoder_int8.safetensors', 'sd3']);
      });

      And('저장된 JSON의 상자 노드와 서브그래프 정의 안 노드 27의 widgets_values가 새 값으로 바뀐다', () => {
        expect(saved.definitions.subgraphs[0]?.nodes[0]?.widgets_values).toEqual([
          'p-h3-image_text_encoder_int8.safetensors',
          'sd3',
        ]);
        expect(saved.nodes[0]?.widgets_values).toEqual(['p-h3-image_text_encoder_int8.safetensors']);
      });
    },
  );

  Scenario('배치만 바꾼 저장은 워크플로를 다시 해석하지 않고 읽기 캐시를 재사용한다', ({ Given, When, Then }) => {
    const reading: WorkflowReading = {
      prompt: { '1': { class_type: 'KSampler', inputs: { steps: 20 } } },
      notes: [],
      widgets: {},
      shape: [],
      special: [],
    };
    let readCalls = 0;
    let reader: FrontendReader;
    let out: WorkflowReading;
    const baseReq = {
      url: 'http://127.0.0.1:8188',
      version: '1.0',
      workflow: {
        nodes: [{ id: 1, type: 'KSampler', pos: [0, 0], size: [200, 100], widgets_values: [20] }],
        groups: [{ title: 'G', bounding: [0, 0, 300, 200] }],
        definitions: {
          subgraphs: [{ id: 's1', nodes: [{ id: 2, type: 'A', pos: [10, 10], size: [100, 50], widgets_values: [1] }] }],
        },
      },
      values: {},
    };

    Given('한 번 읽어서 캐시에 담긴 워크플로가 있다', async () => {
      const store = createMemoryStore();
      const inner: FrontendReader = {
        method: 'test',
        read: async () => {
          readCalls++;
          return reading;
        },
        close: async () => {},
      };
      reader = cachedReader(inner, store);
      await reader.read(baseReq);
      expect(readCalls).toBe(1);
    });

    When('노드의 pos와 size 그리고 묶음의 bounding만 바꾼 워크플로를 다시 읽으면', async () => {
      out = await reader.read({
        ...baseReq,
        workflow: {
          nodes: [{ id: 1, type: 'KSampler', pos: [500, 300], size: [260, 140], widgets_values: [20] }],
          groups: [{ title: 'G', bounding: [480, 280, 400, 240] }],
          definitions: {
            subgraphs: [
              { id: 's1', nodes: [{ id: 2, type: 'A', pos: [90, 80], size: [140, 70], widgets_values: [1] }] },
            ],
          },
        },
      });
    });

    Then('엔진의 화면 해석은 추가로 호출되지 않고 캐시된 읽기 결과를 돌려준다', () => {
      expect(readCalls).toBe(1);
      expect(out).toEqual(reading);
    });
  });

  Scenario('입력 구성을 바꾸지 않는 값 저장은 불필요한 shape 재탐색을 건너뛴다', ({ Given, When, Then }) => {
    let loads = 0;
    let serialized: Record<string, unknown[]>;

    Given('일반 위젯만 바꿀 워크플로가 있다', () => {
      loads = 0;
    });

    When('shape에 속하지 않는 값만 넣어 widgetValues를 실행하면', async () => {
      const steps = { name: 'steps', type: 'number', value: 20 };
      const node = {
        id: 3,
        type: 'KSampler',
        inputs: [],
        widgets: [steps],
        serialize: () => ({ widgets_values: [steps.value] }),
      };
      const graph = { nodes: [node] };
      const page = loadInPage({
        graph,
        rootGraph: graph,
        loadGraphData: async () => {
          loads++;
        },
        graphToPrompt: async () => ({ output: { '3': { class_type: 'KSampler', inputs: { steps: steps.value } } } }),
      });
      const base = { nodes: [{ id: 3, type: 'KSampler', widgets_values: [20] }], links: [] };
      serialized = JSON.parse(await page.widgetValues(base, { '3.steps': 30 })) as Record<string, unknown[]>;
      await page.read(applyWidgetValues(base, serialized), {});
    });

    Then('그래프 적재는 한 번만 일어나고 바뀐 노드의 widgets_values만 돌려준다', () => {
      expect(loads).toBe(1);
      expect(serialized).toEqual({ '3': [30] });
    });
  });
});
