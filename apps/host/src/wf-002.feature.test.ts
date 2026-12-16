import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createComfyHttp, nodeDesc } from '@bitten/comfy';
import type { NodeLocale } from '@bitten/domain';
import {
  type ApiGraph,
  applyValues,
  inputAt,
  layoutOf,
  optionsOf,
  splitGroupValues,
  type WorkflowLayout,
  withGroupModes,
} from '@bitten/domain';
import { expect, vi } from 'vitest';
import { withLive } from '../../../packages/comfy/src/choices.ts';
import { fakeReading } from '../../../packages/comfy/src/fake-reading.ts';
import { localizeLabels, localizeLayout, termsOf } from './workflow-names.ts';
import { runGraph, shownPrompt } from './workflow-run.ts';
import { createWorkflowWarmer } from './workflow-warmer.ts';
import { promotedLabels } from './workflows.ts';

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

  ScenarioOutline('그림 이름은 보낸 프롬프트, 없으면 주 프롬프트다', ({ Given, When, Then }, ex) => {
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

  ScenarioOutline('보낸 칸만 바뀌고 보내지 않은 칸은 워크플로 값 그대로다', ({ Given, When, Then }, ex) => {
    const g: ApiGraph = {
      '25': { class_type: 'CreateBoundingBoxes', inputs: { s: [{ text: 'MOSS' }] } },
      '27': { class_type: 'MOSSImageLayoutPrompt', inputs: { prompt: 'poster' } },
    };
    let out: ApiGraph = g;
    Given('주 프롬프트 {string}의 글이 {string}이고 박스 입력 {string}에 글 {string}가 있다', () => undefined);
    When('{string}으로 실행한다', () => {
      out = runGraph(g, Object.fromEntries(ex['보낸 값'].split(',').map((kv: string) => kv.split('='))));
    });
    Then('주 프롬프트는 {string}이고 박스 글은 {string}이다', () => {
      expect(inputAt(out, '27.prompt')).toBe(ex['프롬프트']);
      expect(inputAt(out, '25.s#/0/text')).toBe(ex['박스']);
    });
  });

  Scenario(
    'wf_002_widget_kind 빈 프롬프트·스위치·숫자·고르기 위젯이 종류와 함께 지도 줄로 온다',
    ({ Given, When, Then, And }) => {
      let wf: Record<string, unknown>;
      let reading: ReturnType<typeof fakeReading>;
      let layout: WorkflowLayout | undefined;
      Given('빈 프롬프트 CLIPTextEncode, 숫자·고르기 KSampler, 이미지 올리기 LoadImage가 있는 워크플로가 있다', () => {
        wf = {
          nodes: [
            { id: 1, type: 'CLIPTextEncode', pos: [0, 0], size: [200, 100] },
            { id: 2, type: 'KSampler', pos: [250, 0], size: [200, 200] },
            { id: 3, type: 'LoadImage', pos: [500, 0], size: [200, 150] },
          ],
          links: [],
        };
      });
      When('fake reading과 layoutOf로 지도를 만들면', () => {
        reading = fakeReading(wf);
        layout = layoutOf(wf, reading.widgets);
      });
      Then('CLIPTextEncode의 "text" 위젯은 빈 글이고 종류가 "textarea"다', () => {
        const w = layout?.nodes.find((n) => n.id === '1')?.widgets?.find((x) => x.name === 'text');
        expect(w).toMatchObject({ name: 'text', value: '', kind: 'textarea' });
      });
      And('KSampler의 "seed" 위젯은 종류가 "number"이고 "sampler_name"은 "combo"다', () => {
        const node = layout?.nodes.find((n) => n.id === '2');
        expect(node?.widgets?.find((x) => x.name === 'seed')?.kind).toBe('number');
        expect(node?.widgets?.find((x) => x.name === 'sampler_name')?.kind).toBe('combo');
      });
      And('LoadImage의 "image" 위젯은 종류가 "upload"이고 uploads에 "3.image"가 있다', () => {
        const node = layout?.nodes.find((n) => n.id === '3');
        expect(node?.widgets?.find((x) => x.name === 'image')?.kind).toBe('upload');
        expect(reading.uploads).toContain('3.image');
      });
    },
  );

  Scenario('wf_002_widget_sockets 선 꽂힌 위젯은 linked, 소켓·출력이 순서대로 온다', ({ Given, When, Then, And }) => {
    let wf: Record<string, unknown>;
    let layout: WorkflowLayout | undefined;
    Given('위젯에 선이 꽂히고 입력 소켓과 출력이 있는 KSampler 워크플로가 있다', () => {
      wf = {
        nodes: [
          {
            id: 2,
            type: 'KSampler',
            pos: [250, 0],
            size: [200, 200],
            inputs: [
              { name: 'model', type: 'MODEL', link: 1 },
              { name: 'positive', type: 'CONDITIONING', link: null },
              { name: 'negative', type: 'CONDITIONING', link: null },
              { name: 'latent_image', type: 'LATENT', link: 2 },
              { name: 'seed', type: 'INT', link: 3, widget: { name: 'seed' } },
            ],
            outputs: [{ name: 'LATENT', type: 'LATENT', links: [4] }],
          },
        ],
        links: [],
      };
    });
    When('fake reading과 layoutOf로 지도를 만들면', () => {
      const reading = fakeReading(wf);
      layout = layoutOf(wf, reading.widgets);
    });
    Then('선이 꽂힌 "seed" 위젯은 linked가 true다', () => {
      const w = layout?.nodes.find((n) => n.id === '2')?.widgets?.find((x) => x.name === 'seed');
      expect(w?.linked).toBe(true);
    });
    And('KSampler의 입력 소켓은 "model", "positive", "negative", "latent_image" 순서다', () => {
      const inputs = layout?.nodes.find((n) => n.id === '2')?.inputs;
      expect(inputs?.map((i) => i.name)).toEqual(['model', 'positive', 'negative', 'latent_image']);
      expect(inputs?.[0]?.linked).toBe(true);
      expect(inputs?.[1]?.linked).toBeUndefined();
    });
    And('KSampler의 출력은 "LATENT"다', () => {
      const outputs = layout?.nodes.find((n) => n.id === '2')?.outputs;
      expect(outputs).toEqual([{ name: 'LATENT', type: 'LATENT', slot: 0, linked: true }]);
    });
  });

  Scenario(
    'wf_002_promoted_prompt 서브그래프에 올린 글 상자는 바깥 이름으로 보이고, 프롬프트 입력에 이어지면 주요 프롬프트다',
    ({ Given, When, Then }) => {
      let graph: ApiGraph = {};
      let role = '';
      let label: string | undefined;
      Given(
        '글 상자 노드 "18:17"이 TextGenerate의 "prompt"로 이어지고 서브그래프에 "positive_prompt"로 올려져 있다',
        () => {
          graph = {
            '18:17': { class_type: 'PrimitiveStringMultiline', inputs: { value: '' } },
            '18:11': { class_type: 'TextGenerate', inputs: { prompt: ['18:17', 0] } },
          };
        },
      );
      When('옵션과 이름을 만들면', () => {
        role = optionsOf(graph).find((o) => o.key === '18:17.value')?.role ?? '';
        const widgets = { 18: { widgets: [{ name: 'value', value: '', from: '18:17', label: 'positive_prompt' }] } };
        label = promotedLabels(widgets, {})['18:17.value']?.label;
      });
      Then('"18:17.value"의 역할은 "prompt"이고 이름은 "positive_prompt"다', () => {
        expect([role, label]).toEqual(['prompt', 'positive_prompt']);
      });
    },
  );

  Scenario(
    'wf_002_prompt_source 글을 잇는 노드의 구분자는 프롬프트가 아니고, 맨 위 글 상자가 프롬프트다',
    ({ Given, When, Then, And }) => {
      let graph: ApiGraph = {};
      let prompts: string[] = [];
      let shown: string | undefined;
      Given(
        '사용자 요청 "18:44"와 시스템 지시 "18:14"를 구분자 "$"로 이어 LLM을 거쳐 CLIPTextEncode에 넣는 워크플로가 있다',
        () => {
          graph = {
            '18:44': { class_type: 'PrimitiveStringMultiline', inputs: { value: '' } },
            '18:14': { class_type: 'PrimitiveStringMultiline', inputs: { value: 'You are a prompt engineer.' } },
            '18:43': {
              class_type: 'StringConcatenate',
              inputs: { string_a: ['18:44', 0], string_b: ['18:14', 0], delimiter: '$' },
            },
            '18:34': { class_type: 'RemotePromptEnhancer', inputs: { prompt: ['18:43', 0], system_prompt: 'follow.' } },
            '18:4': { class_type: 'CLIPTextEncode', inputs: { text: ['18:34', 0] } },
          };
        },
      );
      When('옵션을 만들고 "18:44.value"에 "돗자리 위 여성"을 넣어 실행하면', () => {
        const options = optionsOf(graph);
        prompts = options
          .filter((o) => o.role === 'prompt')
          .map((o) => o.key)
          .sort();
        const sent = { '18:44.value': '돗자리 위 여성' };
        shown = shownPrompt(applyValues(graph, sent), options, sent);
      });
      Then('프롬프트 역할 칸은 "18:14.value,18:44.value"다', () => {
        expect(prompts.join(',')).toBe('18:14.value,18:44.value');
      });
      And('결과에 남는 프롬프트는 "돗자리 위 여성"이다', () => {
        expect(shown).toBe('돗자리 위 여성');
      });
    },
  );

  Scenario(
    'wf_002_definitions_stale 노드 정의를 다시 묻는 동안에도 워크플로는 기다리지 않고 열린다',
    ({ Given, And, When, Then }) => {
      const info = { SaveImage: { input: { required: { mode: [['a', 'b'], {}] } }, output: [] } };
      const prompt = { '1': { class_type: 'SaveImage', inputs: { mode: 'a' } } };
      let asked = 0;
      let hang = false;
      const engine = createComfyHttp({
        id: 'amd',
        label: 'AMD',
        baseUrl: 'http://e',
        fetch: (async (url: string) => {
          if (!String(url).endsWith('/object_info')) return new Response('{}', { status: 404 });
          asked++;
          return hang ? new Promise<Response>(() => {}) : Response.json(info);
        }) as typeof fetch,
        reader: {
          read: async () => ({ prompt, notes: [], widgets: {}, shape: [], special: [] }),
          close: async () => {},
        },
      });
      const ui = { nodes: [], links: [] };
      let read: Promise<unknown>;
      Given('엔진의 노드 정의를 한 번 받아 두었다', async () => {
        await engine.interpret(ui);
      });
      And('기억 간격이 지나 엔진이 노드 정의에 답하지 않는다', () => {
        hang = true;
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(Date.now() + 3_600_000);
      });
      When('워크플로를 읽으면', () => {
        read = Promise.all([engine.interpret(ui), engine.interpret(ui)]);
        vi.useRealTimers();
      });
      Then('받아 둔 노드 정의로 바로 읽는다', async () => {
        const timeout = new Promise((r) => setTimeout(() => r('timeout'), 200));
        expect(await Promise.race([read, timeout])).not.toBe('timeout');
      });
      And('새 노드 정의는 뒤에서 한 번만 다시 묻는다', () => {
        expect(asked).toBe(2);
      });
    },
  );

  Scenario('wf_002_warm 목록을 보면 워크플로를 뒤에서 하나씩 미리 읽어 둔다', ({ Given, When, Then, And }) => {
    const ids = ['a', 'b', 'c'];
    const read: string[] = [];
    let busy = 0;
    let most = 0;
    const warmer = createWorkflowWarmer(async (id) => {
      busy++;
      most = Math.max(most, busy);
      read.push(id);
      await new Promise((r) => setTimeout(r, 5));
      busy--;
      if (id === 'b') throw new Error('읽기 실패');
    });
    Given('워크플로 "a", "b", "c"가 있고 "b"는 읽다가 실패한다', () => {});
    When('목록을 두 번 잇달아 보면', async () => {
      await Promise.all([warmer.warm(ids), warmer.warm(ids)]);
    });
    Then('읽기는 "a", "b", "c" 차례로 한 번씩만 한다', () => expect(read).toEqual(ids));
    And('동시에 읽는 것은 하나뿐이다', () => expect(most).toBe(1));
  });
  // 이름: 엔진 번역을 그대로(WF-002 이름). 상세의 이름 단계만 떼어 본다.
  const vaeLayout: WorkflowLayout = {
    nodes: [
      {
        id: '8',
        type: 'VAEDecode',
        title: 'VAEDecode',
        x: 0,
        y: 0,
        w: 200,
        h: 80,
        mode: 0,
        inputs: [
          { name: 'samples', type: 'LATENT' },
          { name: 'vae', type: 'VAE' },
        ],
        outputs: [{ name: 'IMAGE', type: 'IMAGE' }],
      },
    ],
    links: [],
    groups: [],
  };
  const vaeGraph = { '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], strength: 1 } } };
  const detail = (locale: NodeLocale) => ({
    layout: localizeLayout(vaeLayout, locale),
    terms: termsOf(vaeLayout, locale),
    labels: localizeLabels({}, vaeGraph, locale),
  });

  Scenario('wf_002_locale_name 노드 이름은 ComfyUI 화면 언어의 번역 그대로다', ({ Given, When, Then, And }) => {
    let locale: NodeLocale;
    let got: ReturnType<typeof detail>;
    Given('엔진의 한국어 번역에 VAEDecode가 "VAE 디코드", 입력 samples가 "잠재 데이터"다', () => {
      locale = {
        nodes: {
          VAEDecode: { name: 'VAE 디코드', inputs: { samples: { name: '잠재 데이터' }, strength: { name: '세기' } } },
        },
        types: { IMAGE: '이미지' },
      };
    });
    When('한국어로 VAEDecode 노드가 든 워크플로 상세를 받으면', () => {
      got = detail(locale);
    });
    Then('VAEDecode의 이름은 "VAE 디코드"이고 입력 samples의 이름은 "잠재 데이터"다', () => {
      expect(got.terms?.VAEDecode?.name).toBe('VAE 디코드');
      const n = got.layout.nodes[0];
      expect(n?.inputs?.map((s) => s.label ?? s.name)).toEqual(['잠재 데이터', 'vae']);
      expect(n?.outputs?.[0]?.label).toBe('이미지');
    });
    And('칸 samples가 아닌 값 칸의 이름도 번역을 따른다', () => expect(got.labels['8.strength']?.label).toBe('세기'));
  });

  Scenario('wf_002_locale_desc 번역이 설명을 주지 않으면 용어집 설명으로 채운다', ({ Given, When, Then }) => {
    let got: ReturnType<typeof detail>;
    Given('엔진의 한국어 번역에 VAEDecode 설명이 없다', () => {});
    When('한국어로 VAEDecode 노드가 든 워크플로 상세를 받으면', () => {
      got = detail({ nodes: { VAEDecode: { name: 'VAE 디코드' } }, types: {} });
    });
    Then('VAEDecode의 설명은 용어집 설명이다', () => {
      expect(got.terms?.VAEDecode?.desc).toBe(nodeDesc('VAEDecode'));
      expect(got.terms?.VAEDecode?.desc).toBeTruthy();
    });
  });

  Scenario('wf_002_idle_branch 꺼진 스위치 쪽 노드는 실행 그래프에서 빠진다', ({ Given, When, Then }) => {
    let graph: ApiGraph;
    let out: ApiGraph;
    Given('스위치가 꺼져 있고 켜졌을 때만 쓰는 쪽에 설치 안 된 모델 로더가 달린 그래프가 있다', () => {
      graph = {
        text: { class_type: 'PrimitiveStringMultiline', inputs: { value: 'a cat' } },
        upsampler: { class_type: 'CLIPLoader', inputs: { clip_name: 'missing.safetensors' } },
        generate: { class_type: 'TextGenerateV2', inputs: { prompt: ['text', 0], clip: ['upsampler', 0] } },
        switch: {
          class_type: 'ComfySwitchNode',
          inputs: { switch: false, on_false: ['text', 0], on_true: ['generate', 0] },
        },
        save: { class_type: 'PreviewAny', inputs: { source: ['switch', 0] } },
      };
    });
    When('실행 그래프를 만들면', () => {
      out = runGraph(graph, {});
    });
    Then('꺼진 쪽 로더와 그 로더만 쓰는 노드는 빠지고 다른 곳에서도 쓰는 노드는 남는다', () => {
      expect(Object.keys(out).sort()).toEqual(['save', 'switch', 'text']);
      expect(out.switch?.inputs).toEqual({ switch: false, on_false: ['text', 0] });
    });
  });

  Scenario('wf_002_live_combo 확장이 실행 중에 채운 콤보 목록도 선택지가 된다', ({ Given, When, Then }) => {
    let defined: Record<string, string[]>;
    let live: Record<string, string[]>;
    let out: Record<string, string[]>;
    Given('노드 정의의 profile_id 목록은 "krea2"뿐이고 확장이 위젯 목록에 "minimax3"를 더했다', () => {
      defined = { '40.profile_id': ['krea2'] };
      live = { '40.profile_id': ['krea2', 'minimax3'] };
    });
    When('선택지를 합치면', () => {
      out = withLive(defined, live);
    });
    Then('profile_id 선택지는 "krea2", "minimax3" 차례다', () => {
      expect(out['40.profile_id']).toEqual(['krea2', 'minimax3']);
    });
  });

  Scenario('wf_002_runtime_label 확장이 실행 중에 바꾼 칸 이름은 화면이 읽어 보낸다', ({ Given, When, Then }) => {
    let page: { ready(deadline: number): Promise<boolean>; read(wf: unknown, v: object): Promise<string> };
    let rows: { name: string; label?: string }[] = [];
    Given(
      '프롬프트 개선 노드가 만들어질 때 profile_id 이름은 번역 "모델·프로필"이고 확장이 "모델"로 바꾼다',
      async () => {
        // ComfyUI: 생성자가 번역 이름을 붙이고, onNodeCreated에서 확장이 이름을 바꾼다.
        class Enhancer {
          id = 40;
          type = 'RemotePromptEnhancer';
          widgets = [
            { name: 'profile_id', type: 'combo', value: 'krea2', label: '모델·프로필' },
            { name: 'server_url', type: 'text', value: 'http://x', label: '서버 주소' },
          ];
          onNodeCreated() {
            const w = this.widgets[0];
            if (w) w.label = '모델';
          }
        }
        const graph = { nodes: [] as Enhancer[] };
        const app = {
          extensionManager: {},
          graph,
          rootGraph: graph,
          loadGraphData: async () => {
            const n = new Enhancer();
            n.onNodeCreated();
            graph.nodes = [n];
          },
          graphToPrompt: async () => ({ output: {} }),
        };
        const LiteGraph = { registered_node_types: { KSampler: class {}, RemotePromptEnhancer: Enhancer } };
        const src = readFileSync(new URL('../../../packages/comfy/src/frontend/in-page.js', import.meta.url), 'utf8');
        page = runInNewContext(`${src}; bittenPage`, { window: { app, LiteGraph }, setTimeout, Date });
        expect(await page.ready(Date.now() + 3000)).toBe(true);
      },
    );
    When('엔진 화면이 워크플로를 읽으면', async () => {
      const read = JSON.parse(await page.read({ nodes: [{ id: 40 }] }, {}));
      rows = read.widgets['40'].widgets;
    });
    Then('profile_id 줄의 이름은 "모델"이고 바꾸지 않은 server_url 줄에는 이름이 없다', () => {
      expect(rows.map((r) => [r.name, r.label])).toEqual([
        ['profile_id', '모델'],
        ['server_url', undefined],
      ]);
    });
  });

  Scenario(
    'wf_002_label_priority 실행 중 이름이 번역 이름보다 먼저고 설명은 번역 그대로다',
    ({ Given, When, Then }) => {
      let out: ReturnType<typeof promotedLabels> = {};
      let base: Parameters<typeof promotedLabels>[1] = {};
      let widgets: Parameters<typeof promotedLabels>[0] = {};
      Given('번역은 "40.profile_id"를 "모델·프로필"과 설명 "서버 종류에 따라"로 주고 화면은 "모델"로 읽었다', () => {
        const g = { '40': { class_type: 'RemotePromptEnhancer', inputs: { profile_id: 'krea2' } } };
        const locale: NodeLocale = {
          nodes: {
            RemotePromptEnhancer: { inputs: { profile_id: { name: '모델·프로필', hint: '서버 종류에 따라' } } },
          },
          types: {},
        };
        base = localizeLabels({}, g, locale);
        widgets = { '40': { widgets: [{ name: 'profile_id', value: 'krea2', label: '모델' }] } };
      });
      When('이름을 합치면', () => {
        out = promotedLabels(widgets, base);
      });
      Then('"40.profile_id"의 이름은 "모델"이고 설명은 "서버 종류에 따라"다', () => {
        expect(out['40.profile_id']).toEqual({ label: '모델', hint: '서버 종류에 따라' });
      });
    },
  );

  ScenarioOutline('wf_002_group_off 꺼진 묶음 안 노드는 실행에서 건너뛴다', ({ Given, When, Then }, ex) => {
    let raw: { nodes: { id: number; pos: number[]; size: number[]; mode: number }[]; groups: unknown[] };
    let mode = -1;
    Given('묶음 {string} 안에 이미지 노드 2가 있다', (_c, title: string) => {
      raw = {
        nodes: [{ id: 2, pos: [10, 10], size: [100, 50], mode: 0 }],
        groups: [{ title, bounding: [0, 0, 200, 100] }],
      };
    });
    When('묶음 스위치를 {string}로 두고 실행 그래프를 만들면', () => {
      const { groups } = splitGroupValues({ 'group:0.on': ex['스위치'] === '켬', '2.image': 'a.png' });
      mode = (withGroupModes(raw, groups) as typeof raw).nodes[0]?.mode ?? -1;
    });
    Then('노드 2의 mode는 <mode>다', () => expect(mode).toBe(Number(ex.mode)));
  });
});
