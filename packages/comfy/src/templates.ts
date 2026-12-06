export type ComfyNode = {
  readonly class_type: string;
  readonly inputs: Record<string, unknown>;
};

export type ComfyGraph = Record<string, ComfyNode>;

export interface ModelPreset {
  readonly id: string;
  readonly unetName: string;
  build(params: {
    prompt: string;
    width: number;
    height: number;
    seed: number;
    batch: number;
    prefix: string;
  }): ComfyGraph;
}

const Z_IMAGE_TURBO_BASE: ComfyGraph = {
  '1': {
    class_type: 'UNETLoader',
    inputs: { unet_name: 'z_image/z_image_turbo_int8_convrot.safetensors', weight_dtype: 'default' },
  },
  '2': {
    class_type: 'CLIPLoader',
    inputs: { clip_name: 'qwen3/Huihui-Qwen3-4B-abliterated-v2-int8_convrot.safetensors', type: 'lumina2' },
  },
  '3': { class_type: 'VAELoader', inputs: { vae_name: 'z_image/z_image_vae.safetensors' } },
  '4': { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['1', 0], shift: 3 } },
  '5': {
    class_type: 'CLIPTextEncode',
    inputs: { clip: ['2', 0], text: 'a ceramic mug on a sunlit windowsill, photo' },
  },
  '6': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['5', 0] } },
  '7': { class_type: 'EmptySD3LatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
  '8': {
    class_type: 'KSampler',
    inputs: {
      model: ['4', 0],
      positive: ['5', 0],
      negative: ['6', 0],
      latent_image: ['7', 0],
      seed: 1,
      steps: 8,
      cfg: 1,
      sampler_name: 'res_multistep',
      scheduler: 'simple',
      denoise: 1,
    },
  },
  '9': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
  '10': { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: 'bitten/smoke' } },
};

export const MODEL_PRESETS: Record<string, ModelPreset> = {
  'z-image-turbo': {
    id: 'z-image-turbo',
    unetName: 'z_image/z_image_turbo_int8_convrot.safetensors',
    build: ({ prompt, width, height, seed, batch, prefix }) => {
      const g = structuredClone(Z_IMAGE_TURBO_BASE);
      const set = (id: string, patch: Record<string, unknown>) => {
        const node = g[id];
        if (node) Object.assign(node.inputs, patch);
      };
      set('5', { text: prompt });
      set('7', { width, height, batch_size: batch });
      set('8', { seed });
      set('10', { filename_prefix: prefix });
      return g;
    },
  },
};
