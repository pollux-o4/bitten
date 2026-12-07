import { describe, expect, it } from 'vitest';
import { MODEL_PRESETS, presetFiles } from './templates.ts';

const params = { prompt: 'a fox', width: 1344, height: 768, seed: 7, batch: 1, prefix: 'bitten/amd' };
type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
const byType = (g: Graph, t: string) => Object.entries(g).find(([, n]) => n.class_type === t);

describe('GEN-002 모델 프리셋', () => {
  it('gen_002_presets_offer_three_models', () => {
    expect(Object.keys(MODEL_PRESETS)).toEqual(['z-image-turbo', 'krea2-turbo', 'qwen-image-turbo']);
  });

  it.each(Object.keys(MODEL_PRESETS))('gen_002_%s_graph_is_wired', (id) => {
    const preset = MODEL_PRESETS[id];
    if (!preset) throw new Error(id);
    const g = preset.build(params) as Graph;
    const sampler = byType(g, 'KSampler')?.[1];
    expect(sampler?.inputs.seed).toBe(7);
    expect(sampler?.inputs.steps).toBe(preset.steps);
    expect(sampler?.inputs.cfg).toBe(1);
    // 모든 연결은 그래프 안의 노드를 가리킨다.
    for (const node of Object.values(g))
      for (const v of Object.values(node.inputs))
        if (Array.isArray(v) && typeof v[0] === 'string') expect(g[v[0]], `${id} → ${v[0]}`).toBeDefined();
    const latent = Object.values(g).find((n) => n.class_type.startsWith('Empty'));
    expect(latent?.inputs).toMatchObject({ width: 1344, height: 768, batch_size: 1 });
    expect(byType(g, 'SaveImage')?.[1].inputs.filename_prefix).toBe('bitten/amd');
  });

  it('gen_002_qwen_uses_qwen21_encoder_with_its_negative', () => {
    const g = MODEL_PRESETS['qwen-image-turbo']?.build(params) as Graph;
    const [encId, enc] = byType(g, 'TextEncodeQwenImage21') ?? [];
    expect(enc?.inputs.prompt).toBe('a fox');
    expect(byType(g, 'KSampler')?.[1].inputs.negative).toEqual([encId, 1]);
    expect(byType(g, 'ConditioningZeroOut')).toBeUndefined();
  });

  it('gen_002_krea2_uses_krea2_clip_type', () => {
    const g = MODEL_PRESETS['krea2-turbo']?.build(params) as Graph;
    expect(byType(g, 'CLIPLoader')?.[1].inputs.type).toBe('krea2');
  });

  it('gen_002_preset_files_list_unet_clip_vae', () => {
    const files = presetFiles(MODEL_PRESETS['krea2-turbo'] ?? never());
    expect(files.unet).toMatch(/krea2_turbo/);
    expect(files.clip).toMatch(/Qwen3-VL-4B/);
    expect(files.vae).toMatch(/qwen_image_vae/);
  });
});

function never(): never {
  throw new Error('missing preset');
}
