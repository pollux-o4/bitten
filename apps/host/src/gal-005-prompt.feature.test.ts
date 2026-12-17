import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ApiGraph, requestedPrompt } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { repairAllPrompts } from './prompt-repair-run.ts';
import type { AssetRecord, JobRecord } from './store.ts';

// GAL-005 가져온·옛 결과 프롬프트 사례의 정본은 features/GAL-005-prompt.feature.
const feature = await loadFeature('apps/host/features/GAL-005-prompt.feature');

const ASK = '사막 위 붉은 달';
const box = (value: string) => ({ class_type: 'PrimitiveStringMultiline', inputs: { value } });
const enc = (text: unknown) => ({ class_type: 'CLIPTextEncode', inputs: { text, clip: ['1', 0] } });
const ckpt = { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'sdxl_base_1.0.safetensors' } };
const GRAPHS: Readonly<Record<string, ApiGraph>> = {
  글상자: {
    '1': ckpt,
    '6': enc(ASK),
    '7': enc('blurry'),
    '3': { class_type: 'KSampler', inputs: { positive: ['6', 0], negative: ['7', 0] } },
  },
  잇기: {
    '1': ckpt,
    '10': box(ASK),
    '11': box('film'),
    '12': { class_type: 'StringConcatenate', inputs: { string_a: ['10', 0], string_b: ['11', 0], delimiter: '$' } },
    '6': enc(['12', 0]),
  },
  인핸서: {
    '10': box(ASK),
    '13': box('You rewrite short requests into long English image captions.'),
    '14': { class_type: 'LLMEnhancer', inputs: { prompt: ['10', 0], system_prompt: ['13', 0] } },
    '6': enc(['14', 0]),
  },
  부정만: { '7': enc('blurry, lowres'), '3': { class_type: 'KSampler', inputs: { negative: ['7', 0] } } },
};

/** ComfyUI가 그림 파일에 넣는 tEXt "prompt" 덩어리만 든 PNG */
function pngWith(graph: ApiGraph): Uint8Array {
  const e = new TextEncoder();
  const data = e.encode(`prompt\0${JSON.stringify(graph)}`);
  const chunk = new Uint8Array(12 + data.length);
  new DataView(chunk.buffer).setUint32(0, data.length);
  chunk.set(e.encode('tEXt'), 4);
  chunk.set(data, 8);
  return Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...chunk]);
}

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('gal_005_requested_prompt 그래프에서 요청 글만 고른다', ({ Given, When, Then }, ex) => {
    let graph: ApiGraph = {};
    let text = '';
    Given('그래프 {string}가 있다', () => {
      graph = GRAPHS[ex['그래프'] ?? ''] ?? {};
    });
    When('요청 프롬프트를 찾으면', () => {
      text = requestedPrompt(graph);
    });
    Then('글은 {string}이다', () => {
      expect(text).toBe(ex['글'] ?? '');
    });
  });

  ScenarioOutline('gal_005_repair 깨진 옛 프롬프트만 파일 속 그래프로 고친다', ({ Given, When, Then }, ex) => {
    const graph = GRAPHS['잇기'] ?? {};
    let rec: AssetRecord;
    Given('저장된 프롬프트가 {string}이다', () => {
      const stored = ex['저장'] === '그래프 원문' ? JSON.stringify(graph) : (ex['저장'] ?? '');
      rec = { id: 'a', prompt: stored, media: undefined } as unknown as AssetRecord;
    });
    When('시작할 때 프롬프트를 고치면', async () => {
      await repairAllPrompts(
        {
          list: () => [rec],
          bytes: async () => pngWith(graph),
          put: async (r) => {
            rec = r;
          },
        },
        { getJob: () => undefined, customs: { get: () => undefined } } as never,
        { get: () => undefined } as never,
      );
    });
    Then('프롬프트는 {string}이다', () => {
      expect(rec.prompt).toBe(ex['결과']);
    });
  });

  Scenario(
    'gal_005_repair_from_run 파일에 그래프가 없으면 엔진 실행 기록에서 보낸 칸의 글로 고친다',
    ({ Given, When, Then }) => {
      // 요청 글(18:44)이 지시문(18:14)과 이어져 들어가는 실제 모양: 그래프 규칙만으로는 더 긴 지시문을 고른다.
      const run: ApiGraph = {
        '18:44': box(ASK),
        '18:14': box('$ You are a prompt engineer. Rewrite the request above into a long English caption.'),
        '18:43': {
          class_type: 'StringConcatenate',
          inputs: { string_a: ['18:44', 0], string_b: ['18:14', 0], delimiter: '$' },
        },
        '18:4': enc(['18:43', 0]),
      };
      let rec = { id: 'a', jobId: 'j', prompt: '$' } as unknown as AssetRecord;
      let store: never;
      let engines: never;
      Given('그래프 없는 그림의 프롬프트가 "$"이고 엔진 기록에 실행 그래프가 남아 있다', () => {
        const job = { id: 'j', engine: 'amd', promptId: 'p1', custom: 'c' } as unknown as JobRecord;
        store = { getJob: () => job, customs: { get: () => ({ exposed: ['18:44.value'] }) } } as never;
        engines = {
          get: () => ({ history: async () => ({ items: [{ promptId: 'p1', images: [], graph: run }] }) }),
        } as never;
      });
      When('시작할 때 프롬프트를 고치면', async () => {
        await repairAllPrompts(
          {
            list: () => [rec],
            bytes: async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
            put: async (r) => {
              rec = r;
            },
          },
          store,
          engines,
        );
      });
      Then('프롬프트는 보낸 칸의 글 "사막 위 붉은 달"이다', () => {
        expect(rec.prompt).toBe(ASK);
      });
    },
  );

  Scenario(
    'gal_005_used_from_run 탐침 전 결과도 프롬프트 선의 미리보기 글로 실제 프롬프트를 채운다',
    ({ Given, When, Then }) => {
      const LONG = 'A candid photograph of a red moon over the desert at dusk';
      let rec = { id: 'a', jobId: 'j', prompt: ASK } as unknown as AssetRecord;
      let engines: never;
      let store: never;
      Given('요청 글이 다듬기를 거쳐 미리보기 노드를 지나 인코더로 들어간 실행 기록이 있다', () => {
        const run: ApiGraph = {
          '10': box(ASK),
          '14': { class_type: 'LLMEnhancer', inputs: { prompt: ['10', 0] } },
          '13': { class_type: 'PreviewAny', inputs: { source: ['14', 0] } },
          '6': enc(['13', 0]),
        };
        store = {
          getJob: () => ({ id: 'j', engine: 'amd', promptId: 'p1' }),
          customs: { get: () => undefined },
        } as never;
        engines = {
          get: () => ({
            history: async () => ({ items: [{ promptId: 'p1', images: [], graph: run, texts: { '13': [LONG] } }] }),
          }),
        } as never;
      });
      When('시작할 때 실제 프롬프트를 채우면', async () => {
        await repairAllPrompts(
          {
            list: () => [rec],
            bytes: async () => null,
            put: async (r) => {
              rec = r;
            },
          },
          store,
          engines,
        );
      });
      Then('실제 프롬프트는 미리보기 노드가 남긴 글이다', () => {
        expect(rec.usedPrompt).toBe(LONG);
      });
    },
  );
});

describe('gal_005_repair_all_prompts', () => {
  it('gal_005_history_once 두 복구를 함께 실행해도 엔진당 history는 1회만 호출한다', async () => {
    const LONG = 'A candid photograph of a red moon over the desert at dusk';
    const run: ApiGraph = {
      '10': box(ASK),
      '14': { class_type: 'LLMEnhancer', inputs: { prompt: ['10', 0] } },
      '13': { class_type: 'PreviewAny', inputs: { source: ['14', 0] } },
      '6': enc(['13', 0]),
    };
    let rec = { id: 'a', jobId: 'j', prompt: '$' } as unknown as AssetRecord;
    let historyCalls = 0;
    const store = {
      getJob: () => ({ id: 'j', engine: 'amd', promptId: 'p1' }),
      customs: { get: () => undefined },
    } as never;
    const engines = {
      get: () => ({
        history: async () => {
          historyCalls++;
          return { items: [{ promptId: 'p1', images: [], graph: run, texts: { '13': [LONG] } }] };
        },
      }),
    } as never;

    await repairAllPrompts(
      {
        list: () => [rec],
        bytes: async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
        put: async (r) => {
          rec = r;
        },
      },
      store,
      engines,
    );

    expect(historyCalls).toBe(1);
    expect(rec.prompt).toBe(ASK);
    expect(rec.usedPrompt).toBe(LONG);
  });
});
