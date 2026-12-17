import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ApiGraph, requestedPrompt } from '@bitten/domain';
import { expect } from 'vitest';
import { repairPrompts } from './prompt-repair.ts';
import type { AssetRecord } from './store.ts';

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

describeFeature(feature, ({ ScenarioOutline }) => {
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
      await repairPrompts({
        list: () => [rec],
        bytes: async () => pngWith(graph),
        put: async (r) => {
          rec = r;
        },
      });
    });
    Then('프롬프트는 {string}이다', () => {
      expect(rec.prompt).toBe(ex['결과']);
    });
  });
});
