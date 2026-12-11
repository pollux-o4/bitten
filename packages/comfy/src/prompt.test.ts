import { describe, expect, it } from 'vitest';
import type { ObjectInfo } from './object-info.ts';
import { toPrompt } from './prompt.ts';
import type { UiWorkflow } from './ui-workflow.ts';
import { nodeWidgets } from './widgets.ts';

const INFO: ObjectInfo = {
  CreateBoundingBoxes: {
    input: {
      required: { width: ['INT', {}], height: ['INT', {}], editor_state: ['BOUNDING_BOXES', { default: [] }] },
      optional: { bboxes: ['BOUNDING_BOX,ARRAY,STRING', {}] },
    },
    output: ['BOUNDING_BOX'],
    output_name: ['bboxes'],
  },
  CheckpointLoaderSimple: {
    input: { required: {} },
    output: ['MODEL'],
    output_name: ['MODEL'],
  },
  KSampler: {
    input: {
      required: {
        model: ['MODEL'],
        seed: ['INT', { default: 0, control_after_generate: true }],
        steps: ['INT', { default: 20 }],
      },
      optional: {},
    },
    output: ['LATENT'],
    output_name: ['LATENT'],
  },
  LoadImage: {
    input: {
      required: {
        image: [['a.png', 'b.png'], { image_upload: true }],
      },
      optional: {},
    },
    output: ['IMAGE', 'MASK'],
    output_name: ['IMAGE', 'MASK'],
  },
  DynNode: {
    input: {
      required: {
        mode: [
          'COMFY_DYNAMICCOMBO_V3',
          {
            options: [
              { key: 'fast', inputs: { required: { steps: ['INT', { default: 4 }] } } },
              { key: 'full', inputs: { required: { cfg: ['FLOAT', { default: 7.5 }] } } },
            ],
          },
        ],
      },
      optional: {},
    },
    output: ['IMAGE'],
    output_name: ['IMAGE'],
  },
  FilterImage: {
    input: {
      required: {
        image: ['IMAGE'],
        strength: ['FLOAT', { default: 1.0 }],
      },
      optional: {},
    },
    output: ['IMAGE'],
    output_name: ['IMAGE'],
  },
  SaveImage: {
    input: {
      required: {
        images: ['IMAGE'],
        filename_prefix: ['STRING', { default: 'ComfyUI' }],
      },
      optional: {},
    },
    output: [],
    output_name: [],
  },
  ArrayNode: {
    input: {
      required: {
        items: ['STRING', { default: 'x' }],
      },
      optional: {},
    },
    output: ['STRING'],
    output_name: ['STRING'],
  },
};

describe('toPrompt', () => {
  it('wf_002_plain_links_and_control_after_generate_and_image_upload', () => {
    const wf: UiWorkflow = {
      nodes: [
        { id: 99, type: 'CheckpointLoaderSimple' },
        { id: 1, type: 'LoadImage', widgets_values: ['a.png', 'image'] },
        {
          id: 2,
          type: 'KSampler',
          inputs: [{ name: 'model', type: 'MODEL', link: 1 }],
          widgets_values: [42, 'randomize', 12],
        },
        {
          id: 3,
          type: 'SaveImage',
          inputs: [{ name: 'images', type: 'IMAGE', link: 2 }],
          widgets_values: ['out'],
        },
      ],
      links: [
        [1, 99, 0, 2, 0, 'MODEL'],
        [2, 1, 0, 3, 0, 'IMAGE'],
      ],
    };
    const { prompt } = toPrompt(wf, INFO);
    expect(prompt['1']).toEqual({ class_type: 'LoadImage', inputs: { image: 'a.png' } });
    expect(prompt['2']).toEqual({
      class_type: 'KSampler',
      inputs: { model: ['99', 0], seed: 42, steps: 12 },
    });
    expect(prompt['3']).toEqual({
      class_type: 'SaveImage',
      inputs: { images: ['1', 0], filename_prefix: 'out' },
    });
  });

  it('wf_002_dynamic_combo_and_defaults_when_short_or_null', () => {
    const wf: UiWorkflow = {
      nodes: [
        {
          id: 1,
          type: 'DynNode',
          widgets_values: ['fast', 8],
        },
        {
          id: 2,
          type: 'SaveImage',
          inputs: [{ name: 'images', type: 'IMAGE', link: 1 }],
          widgets_values: [null as unknown as string],
        },
      ],
      links: [[1, 1, 0, 2, 0, 'IMAGE']],
    };
    const { prompt } = toPrompt(wf, INFO);
    expect(prompt['1']).toEqual({
      class_type: 'DynNode',
      inputs: { mode: 'fast', 'mode.steps': 8 },
    });
    expect(prompt['2']).toEqual({
      class_type: 'SaveImage',
      inputs: { images: ['1', 0], filename_prefix: 'ComfyUI' },
    });
  });

  it('wf_002_no_saved_value_and_no_default_leaves_input_absent_not_undefined', () => {
    // 엔진에 이미지가 하나도 없으면 콤보 선택지가 비어 기본값도 없다.
    const info: ObjectInfo = {
      ...INFO,
      LoadImage: {
        output: ['IMAGE', 'MASK'],
        output_name: ['IMAGE', 'MASK'],
        input: { required: { image: [[], { image_upload: true }] } },
      },
    };
    const wf: UiWorkflow = { nodes: [{ id: 1, type: 'LoadImage' }], links: [] };
    expect(toPrompt(wf, info).prompt['1']?.inputs).toEqual({});
  });
  it('wf_002_mode_never_dropped_and_bypass_and_reroute_and_primitive', () => {
    const wf: UiWorkflow = {
      nodes: [
        { id: 1, type: 'LoadImage', widgets_values: ['a.png', 'image'] },
        {
          id: 2,
          type: 'FilterImage',
          mode: 4,
          inputs: [{ name: 'image', type: 'IMAGE', link: 1 }],
          outputs: [{ type: 'IMAGE', links: [2] }],
          widgets_values: [0.5],
        },
        {
          id: 3,
          type: 'Reroute',
          inputs: [{ name: '', type: 'IMAGE', link: 2 }],
          outputs: [{ type: 'IMAGE', links: [3] }],
        },
        {
          id: 4,
          type: 'SaveImage',
          inputs: [{ name: 'images', type: 'IMAGE', link: 3 }],
          widgets_values: ['bypassed'],
        },
        {
          id: 5,
          type: 'FilterImage',
          mode: 2,
          inputs: [{ name: 'image', type: 'IMAGE', link: 1 }],
          outputs: [{ type: 'IMAGE', links: [4] }],
          widgets_values: [0.2],
        },
        {
          id: 6,
          type: 'SaveImage',
          inputs: [{ name: 'images', type: 'IMAGE', link: 4 }],
          widgets_values: ['muted'],
        },
        {
          id: 7,
          type: 'PrimitiveNode',
          outputs: [{ type: 'STRING', links: [5] }],
          widgets_values: ['from-primitive'],
        },
        {
          id: 8,
          type: 'SaveImage',
          inputs: [
            { name: 'images', type: 'IMAGE', link: 1 },
            { name: 'filename_prefix', type: 'STRING', link: 5, widget: { name: 'filename_prefix' } },
          ],
          widgets_values: ['target-val'],
        },
      ],
      links: [
        [1, 1, 0, 2, 0, 'IMAGE'],
        [2, 2, 0, 3, 0, 'IMAGE'],
        [3, 3, 0, 4, 0, 'IMAGE'],
        [4, 5, 0, 6, 0, 'IMAGE'],
        [5, 7, 0, 8, 1, 'STRING'],
      ],
    };
    const { prompt } = toPrompt(wf, INFO);
    expect(prompt['2']).toBeUndefined();
    expect(prompt['3']).toBeUndefined();
    expect(prompt['4']?.inputs.images).toEqual(['1', 0]);
    expect(prompt['5']).toBeUndefined();
    expect(prompt['6']?.inputs.images).toBeUndefined();
    expect(prompt['7']).toBeUndefined();
    expect(prompt['8']?.inputs.filename_prefix).toBe('target-val');
  });

  it('wf_002_subgraph_outer_inner_and_unlinked_container_widget', () => {
    const wf: UiWorkflow = {
      nodes: [
        { id: 1, type: 'LoadImage', widgets_values: ['a.png', 'image'] },
        {
          id: 10,
          type: 'sub-1',
          inputs: [
            { name: 'img', type: 'IMAGE', link: 1 },
            { name: 'prefix', type: 'STRING', link: null, widget: { name: 'prefix' } },
          ],
          outputs: [{ type: 'IMAGE', links: [2] }],
          widgets_values: ['from-container'],
        },
        {
          id: 2,
          type: 'SaveImage',
          inputs: [{ name: 'images', type: 'IMAGE', link: 2 }],
          widgets_values: ['final'],
        },
      ],
      links: [
        [1, 1, 0, 10, 0, 'IMAGE'],
        [2, 10, 0, 2, 0, 'IMAGE'],
      ],
      definitions: {
        subgraphs: [
          {
            id: 'sub-1',
            inputs: [
              { name: 'img', linkIds: [101] },
              { name: 'prefix', linkIds: [102] },
            ],
            outputs: [{ name: 'out', linkIds: [103] }],
            nodes: [
              {
                id: 20,
                type: 'FilterImage',
                inputs: [{ name: 'image', type: 'IMAGE', link: 101 }],
                outputs: [{ type: 'IMAGE', links: [103] }],
                widgets_values: [0.8],
              },
              {
                id: 21,
                type: 'SaveImage',
                inputs: [
                  { name: 'images', type: 'IMAGE', link: 101 },
                  { name: 'filename_prefix', type: 'STRING', link: 102, widget: { name: 'filename_prefix' } },
                ],
                widgets_values: ['inner-default'],
              },
            ],
            links: [
              { id: 101, origin_id: -10, origin_slot: 0, target_id: 20, target_slot: 0 },
              { id: 102, origin_id: -10, origin_slot: 1, target_id: 21, target_slot: 1 },
              { id: 103, origin_id: 20, origin_slot: 0, target_id: -20, target_slot: 0 },
            ],
          },
        ],
      },
    };
    const { prompt } = toPrompt(wf, INFO);
    expect(prompt['10:20']).toEqual({
      class_type: 'FilterImage',
      inputs: { image: ['1', 0], strength: 0.8 },
    });
    expect(prompt['10:21']).toEqual({
      class_type: 'SaveImage',
      inputs: { images: ['1', 0], filename_prefix: 'from-container' },
    });
    expect(prompt['2']?.inputs.images).toEqual(['10:20', 0]);
  });

  it('wf_002_missing_types_notes_and_array_wrapping', () => {
    const connectedMissing: UiWorkflow = {
      nodes: [
        { id: 1, type: 'UnknownNode', outputs: [{ type: 'IMAGE', links: [1] }] },
        { id: 2, type: 'SaveImage', inputs: [{ name: 'images', type: 'IMAGE', link: 1 }], widgets_values: ['x'] },
      ],
      links: [[1, 1, 0, 2, 0, 'IMAGE']],
    };
    expect(() => toPrompt(connectedMissing, INFO)).toThrow('UnknownNode');

    const isolatedAndLeftover: UiWorkflow = {
      nodes: [
        { id: 1, type: 'IsolatedUnknown' },
        { id: 2, type: 'ArrayNode', widgets_values: [['a', 'b'], 'extra-widget'] },
      ],
      links: [],
    };
    const { prompt, notes } = toPrompt(isolatedAndLeftover, INFO);
    expect(prompt['1']).toBeUndefined();
    expect(prompt['2']).toEqual({
      class_type: 'ArrayNode',
      inputs: { items: { __value__: ['a', 'b'] } },
    });
    expect(notes.some((n) => n.includes('IsolatedUnknown'))).toBe(true);
    expect(notes.some((n) => n.includes('ArrayNode'))).toBe(true);
  });
});

// 프론트엔드 핵심 위젯 종류(BOUNDING_BOXES 등)도 칸이다: 저장 값이 프롬프트에 들어가야 엔진 검증을 통과한다.
it('wf_002_프론트엔드_위젯_종류의_값도_프롬프트에_들어간다', () => {
  const box = { x: 0, y: 0, width: 8, height: 8 };
  const wf: UiWorkflow = {
    nodes: [{ id: 25, type: 'CreateBoundingBoxes', widgets_values: [512, 256, [box], []] }],
    links: [],
  };
  expect(toPrompt(wf, INFO).prompt['25']?.inputs).toEqual({
    width: 512,
    height: 256,
    editor_state: { __value__: [box] },
  });
});

describe('nodeWidgets', () => {
  // 실제 공식 템플릿(image_moss_image_t2i_bboxes) 모양: 저장된 컨테이너 inputs가 정의보다 짧고 낡았다.
  // 프론트엔드는 정의 입력으로 컨테이너 위젯을 다시 만들므로 widgets_values는 정의 입력(위젯 달린 것) 순서다.
  const STALE: UiWorkflow = {
    nodes: [
      {
        id: 18,
        type: 'sub-s',
        inputs: [
          { name: 'seed', widget: { name: 'seed' } },
          { name: 'cfg', widget: { name: 'cfg' } },
        ],
        widgets_values: [42, 25, 'euler', 2.5],
      },
    ],
    links: [],
    definitions: {
      subgraphs: [
        {
          id: 'sub-s',
          nodes: [
            {
              id: 7,
              type: 'KSampler',
              inputs: ['seed', 'steps', 'sampler_name', 'cfg'].map((n, i) => ({
                name: n,
                widget: { name: n },
                link: 10 + i,
              })),
              widgets_values: [1, 'fixed', 2, 3, 'ddim', 'normal', 1],
            },
          ],
          links: [10, 11, 12, 13].map((id, i) => [id, -10, i, 7, i, 'INT'] as const),
          inputs: ['seed', 'steps', 'sampler_name', 'cfg', 'image'].map((name, i) => ({
            name,
            linkIds: i < 4 ? [10 + i] : [],
            ...(i === 3 ? { label: 'guidance' } : {}),
          })),
          outputs: [],
        },
      ],
    },
  };
  // label: 정의 입력에 붙인 이름(프론트엔드가 상자 위젯에 보이는 이름). 같은 위젯 이름(switch 둘)을 구분한다.
  it('wf_002_서브그래프_컨테이너_값은_정의_입력_순서로_읽고_안쪽_노드를_가리킨다', () => {
    expect(nodeWidgets(STALE, INFO)['18']?.widgets).toEqual([
      { name: 'seed', value: 42, from: '18:7' },
      { name: 'steps', value: 25, from: '18:7' },
      { name: 'sampler_name', value: 'euler', from: '18:7' },
      { name: 'cfg', value: 2.5, from: '18:7', label: 'guidance' },
    ]);
  });
  it('wf_002_서브그래프_컨테이너_값이_실행_프롬프트에_들어간다', () => {
    const inputs = toPrompt(STALE, INFO).prompt['18:7']?.inputs ?? {};
    expect([inputs.seed, inputs.steps, inputs.sampler_name, inputs.cfg]).toEqual([42, 25, 'euler', 2.5]);
  });
  it('wf_002_위젯_이름은_변환과_같은_규칙_서브그래프는_입력이름_없는노드는_missing', () => {
    const wf: UiWorkflow = {
      nodes: [
        { id: 3, type: 'KSampler', widgets_values: [7, 'randomize', 20, 8, 'euler', 'normal', 1] },
        { id: 4, type: 'GhostNode', widgets_values: ['x', null] },
        {
          id: 5,
          type: 'sub-1',
          inputs: [
            { name: 'a', widget: { name: 'seed' } },
            { name: 'm', link: 1 },
          ],
          widgets_values: [42],
        },
        { id: 6, type: 'Note', widgets_values: [''] },
        { id: 7, type: 'KSampler', widgets_values: [7] },
      ],
      links: [],
      definitions: { subgraphs: [{ id: 'sub-1', nodes: [], links: [], inputs: [], outputs: [] }] },
    };
    const w = nodeWidgets(wf, INFO);
    expect(w['3']?.widgets.slice(0, 2)).toEqual([
      { name: 'seed', value: 7 },
      { name: 'steps', value: 20 },
    ]);
    expect(w['4']).toEqual({ widgets: [{ name: '', value: 'x' }], missing: true });
    expect(w['5']).toEqual({ widgets: [{ name: 'seed', value: 42 }] });
    expect(w['6']).toBeUndefined();
    // 파일 값이 모자라면 빈 칸은 싣지 않는다(계약: value 필수).
    expect(w['7']?.widgets.every((r) => r.value !== undefined)).toBe(true);
  });
});
