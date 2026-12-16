import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type ApiGraph, PROBE_PREFIX, usedPromptOf, withPromptProbes } from '@bitten/domain';
import { expect } from 'vitest';

// GEN-001 실제 프롬프트 사례의 정본은 features/GEN-001-used-prompt.feature.
const feature = await loadFeature('apps/host/features/GEN-001-used-prompt.feature');

const box = (value: string) => ({ class_type: 'PrimitiveStringMultiline', inputs: { value } });
const llm = { class_type: 'RemotePromptEnhancer', inputs: { prompt: ['18:44', 0] } };
const SHAPES: Readonly<Record<string, ApiGraph>> = {
  '요청을 LLM으로 다듬어 넣음': {
    '18:44': box('돗자리'),
    '18:34': llm,
    '18:4': { class_type: 'CLIPTextEncode', inputs: { text: ['18:34', 0] } },
  },
  '글 상자를 바로 넣음': {
    '18:44': box('돗자리'),
    '18:4': { class_type: 'CLIPTextEncode', inputs: { text: ['18:44', 0] } },
  },
  '위젯에 직접 씀': { '6': { class_type: 'CLIPTextEncode', inputs: { text: '돗자리' } } },
  '부정 칸만 다듬음': {
    '18:44': box('blurry'),
    '18:34': llm,
    '18:5': { class_type: 'CLIPTextEncode', inputs: { text: ['18:34', 0] } },
    '7': { class_type: 'KSampler', inputs: { negative: ['18:5', 0] } },
  },
  '두 인코더가 같은 글을 받음': {
    '18:44': box('돗자리'),
    '18:34': llm,
    '18:4': { class_type: 'CLIPTextEncode', inputs: { text: ['18:34', 0] } },
    '20': { class_type: 'CLIPTextEncodeFlux', inputs: { t5xxl: 'x', prompt: ['18:34', 0] } },
  },
};

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('gen_001_probe 긍정 프롬프트가 계산된 글을 받을 때만 탐침을 단다', ({ Given, When, Then }, ex) => {
    let graph: ApiGraph = {};
    let probes: string[] = [];
    Given('"<모양>" 워크플로가 있다', () => {
      graph = SHAPES[ex['모양']] ?? {};
    });
    When('실행 그래프에 탐침을 달면', () => {
      const next = withPromptProbes(graph);
      probes = Object.entries(next)
        .filter(([id]) => id.startsWith(PROBE_PREFIX))
        .map(([, n]) => (n.inputs.source as [string, number]).join(':'));
    });
    Then('탐침은 "<탐침>"이다', () => {
      expect(probes.join(',') || '없음').toBe(ex['탐침']);
    });
  });

  ScenarioOutline('gen_001_used_prompt 실제 글이 요청과 다를 때만 남긴다', ({ Given, When, Then }, ex) => {
    let texts: string[] = [];
    let used: string | undefined;
    Given('요청이 "<요청>"이고 탐침이 받은 글이 "<받은 글>"이다', () => {
      texts = ex['받은 글'] ? ex['받은 글'].split('|') : [];
    });
    When('실제 프롬프트를 정하면', () => {
      used = usedPromptOf(texts, ex['요청']);
    });
    Then('남는 실제 프롬프트는 "<실제>"다', () => {
      expect(used ?? '없음').toBe(ex['실제'].replace('\\n\\n', '\n\n'));
    });
  });
});
