import { describe, expect, it } from 'vitest';
import { isUsable, readinessOf, relinkGraph } from './model-link.ts';

describe('모델 연결', () => {
  const files = new Set(['a.safetensors', 'moss-몰라.safetensors']);

  it('wf_002_model_readiness', () => {
    expect(readinessOf('a.safetensors', files, { 'a.safetensors': 'x' })).toEqual({ state: 'present' });
    expect(readinessOf('moss.safetensors', files, { 'moss.safetensors': 'moss-몰라.safetensors' })).toEqual({
      state: 'linked',
      file: 'moss-몰라.safetensors',
    });
    expect(readinessOf('moss.safetensors', files, { 'moss.safetensors': 'gone.safetensors' })).toEqual({
      state: 'broken',
      file: 'gone.safetensors',
    });
    expect(readinessOf('none', files, {})).toEqual({ state: 'missing' });
    expect(isUsable({ state: 'broken', file: 'x' })).toBe(false);
  });

  it('wf_002_relink_graph', () => {
    const graph = {
      '1': { class_type: 'UNETLoader', inputs: { unet_name: 'moss.safetensors', weight_dtype: 'default' } },
      '2': { class_type: 'KSampler', inputs: { seed: 1, model: ['1', 0] } },
    };
    const out = relinkGraph(graph, { 'moss.safetensors': 'moss-몰라.safetensors' });
    expect(out['1']?.inputs.unet_name).toBe('moss-몰라.safetensors');
    expect(out['2']).toBe(graph['2']);
    expect(graph['1'].inputs.unet_name).toBe('moss.safetensors');
    expect(relinkGraph(graph, { other: 'x' })).toBe(graph);
    expect(relinkGraph(graph, {})).toBe(graph);
    expect(readinessOf('constructor', files, {})).toEqual({ state: 'missing' });
  });
});
