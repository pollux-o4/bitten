import { describe, expect, it } from 'vitest';
import { indexModelFiles, isUsable, readinessOf, relinkGraph } from './model-link.ts';

describe('모델 연결', () => {
  const files = indexModelFiles([
    'a.safetensors',
    'moss-몰라.safetensors',
    'moss/sft.safetensors',
    'z/sft.safetensors',
    'old/b.safetensors',
  ]);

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
    // 하위 폴더에 같은 이름: 자동으로 찾되(정렬 첫째), 사람이 고른 연결이 앞선다. 끊긴 연결보다는 찾은 파일.
    expect(readinessOf('sft.safetensors', files, {})).toEqual({ state: 'found', file: 'moss/sft.safetensors' });
    expect(readinessOf('sft.safetensors', files, { 'sft.safetensors': 'a.safetensors' })).toEqual({
      state: 'linked',
      file: 'a.safetensors',
    });
    expect(readinessOf('b.safetensors', files, { 'b.safetensors': 'gone' })).toEqual({
      state: 'found',
      file: 'old/b.safetensors',
    });
    expect(isUsable({ state: 'found', file: 'x' })).toBe(true);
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
    // 엔진 선택지에 없는 이름은 하위 폴더 같은 이름으로, 선택지에 있으면 그대로.
    const nested = relinkGraph(graph, {}, { '1.unet_name': ['moss/moss.safetensors', 'x.safetensors'] });
    expect(nested['1']?.inputs.unet_name).toBe('moss/moss.safetensors');
    expect(relinkGraph(graph, {}, { '1.unet_name': ['moss.safetensors', 'moss/moss.safetensors'] })).toBe(graph);
    expect(relinkGraph(graph, {})).toBe(graph);
    expect(readinessOf('constructor', files, {})).toEqual({ state: 'missing' });
  });
});
