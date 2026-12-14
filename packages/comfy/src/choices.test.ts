import { describe, expect, it } from 'vitest';
import { choicesOf, labelsOf } from './choices.ts';
import type { ObjectInfo } from './object-info.ts';

const info = {
  UNETLoader: {
    input: {
      required: { unet_name: [['a.safetensors', 'b/c.safetensors'], {}], weight_dtype: [['default', 'fp8'], {}] },
    },
    output: [],
    output_name: [],
  },
  KSampler: {
    input: { required: { steps: ['INT', {}], sampler_name: ['COMBO', { options: ['euler', 'dpmpp_2m'] }] } },
    output: [],
    output_name: [],
  },
} as unknown as ObjectInfo;

describe('choicesOf', () => {
  it('wf_002_콤보 입력은 엔진 object_info의 선택지를 싣고, 숫자·링크·없는 노드는 뺀다', () => {
    const c = choicesOf(
      {
        '1': { class_type: 'UNETLoader', inputs: { unet_name: 'a.safetensors', weight_dtype: 'default' } },
        '2': { class_type: 'KSampler', inputs: { steps: 8, sampler_name: 'euler', model: ['1', 0] } },
        '3': { class_type: 'Custom', inputs: { x: 'y' } },
      },
      info,
    );
    expect(c).toEqual({
      '1.unet_name': ['a.safetensors', 'b/c.safetensors'],
      '1.weight_dtype': ['default', 'fp8'],
      '2.sampler_name': ['euler', 'dpmpp_2m'],
    });
  });

  it('wf_002_labels_from_object_info', () => {
    const labelInfo = {
      KSampler: {
        input: {
          required: {
            steps: ['INT', { display_name: 'Steps', tooltip: 'Sampling steps' }],
            cfg: ['FLOAT', {}],
            model: ['MODEL', {}],
          },
        },
        output: [],
        output_name: [],
      },
    } as unknown as ObjectInfo;

    const labels = labelsOf(
      {
        '2': { class_type: 'KSampler', inputs: { steps: 20, cfg: 7, model: ['1', 0] } },
      },
      labelInfo,
    );
    expect(labels).toEqual({
      '2.steps': { label: 'Steps', hint: 'Sampling steps' },
    });
  });
});
