// GEN-002: 모델 프리셋 원본. 레시피(파일·단계·인코더)만 다르고 그래프 모양은 하나다.
// 증류 모델이라 CFG 1에 빈 부정 조건을 쓴다. 노드 id는 고정(5 인코드, 7 잠재, 8 샘플러, 10 저장).

type ComfyNode = { readonly class_type: string; readonly inputs: Record<string, unknown> };
type ComfyGraph = Record<string, ComfyNode>;

interface Recipe {
  readonly id: string;
  readonly label: string;
  readonly unet: string;
  readonly clip: string;
  readonly clipType: string;
  readonly vae: string;
  readonly steps: number;
  readonly latent: 'EmptySD3LatentImage' | 'EmptyLatentImage';
  readonly sampler: string;
  readonly shift?: number;
  /** qwen21: TextEncodeQwenImage21이 긍정·부정 조건을 함께 낸다. */
  readonly encoder: 'text' | 'qwen21';
}

interface BuildParams {
  prompt: string;
  width: number;
  height: number;
  seed: number;
  batch: number;
  prefix: string;
}

export interface ModelPreset extends Recipe {
  build(params: BuildParams): ComfyGraph;
}

const RECIPES: readonly Recipe[] = [
  {
    id: 'z-image-turbo',
    label: 'Z-Image Turbo',
    unet: 'z_image/z_image_turbo_int8_convrot.safetensors',
    clip: 'qwen3/Huihui-Qwen3-4B-abliterated-v2-int8_convrot.safetensors',
    clipType: 'lumina2',
    vae: 'z_image/z_image_vae.safetensors',
    steps: 8,
    latent: 'EmptySD3LatentImage',
    sampler: 'res_multistep',
    shift: 3,
    encoder: 'text',
  },
  {
    id: 'krea2-turbo',
    label: 'Krea 2 Turbo',
    unet: 'krea2/krea2_turbo_int8_convrot.safetensors',
    clip: 'qwen3_vl/Huihui-Qwen3-VL-4B-Thinking-abliterated-int8_convrot.safetensors',
    clipType: 'krea2',
    vae: 'qwen_image/qwen_image_vae.safetensors',
    steps: 10,
    latent: 'EmptySD3LatentImage',
    sampler: 'euler',
    encoder: 'text',
  },
  {
    id: 'qwen-image-turbo',
    label: 'Qwen Image 2.1 Turbo',
    unet: 'qwen21/Qwen-Image-2.1-viggle-turbo-v0.3-6step-int8_convrot.safetensors',
    clip: 'qwen_image/qwenImage21_v21_txt_3239856.safetensors',
    clipType: 'qwen_image',
    vae: 'qwen_image/qwen_image_2.1_vae_bf16.safetensors',
    steps: 6,
    latent: 'EmptyLatentImage',
    sampler: 'euler',
    encoder: 'qwen21',
  },
];

function build(r: Recipe, p: BuildParams): ComfyGraph {
  const model = r.shift === undefined ? ['1', 0] : ['4', 0];
  const g: ComfyGraph = {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: r.unet, weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: r.clip, type: r.clipType } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: r.vae } },
    '7': { class_type: r.latent, inputs: { width: p.width, height: p.height, batch_size: p.batch } },
    '8': {
      class_type: 'KSampler',
      inputs: {
        model,
        positive: ['5', 0],
        negative: r.encoder === 'qwen21' ? ['5', 1] : ['6', 0],
        latent_image: ['7', 0],
        seed: p.seed,
        steps: r.steps,
        cfg: 1,
        sampler_name: r.sampler,
        scheduler: 'simple',
        denoise: 1,
      },
    },
    '9': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    '10': { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: p.prefix } },
  };
  if (r.shift !== undefined)
    g['4'] = { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['1', 0], shift: r.shift } };
  if (r.encoder === 'qwen21') {
    g['5'] = {
      class_type: 'TextEncodeQwenImage21',
      inputs: { clip: ['2', 0], prompt: p.prompt, negative_prompt: '', resolution: 1024 },
    };
  } else {
    g['5'] = { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: p.prompt } };
    g['6'] = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['5', 0] } };
  }
  return g;
}

export const MODEL_PRESETS: Record<string, ModelPreset> = Object.fromEntries(
  RECIPES.map((r) => [r.id, { ...r, build: (p: BuildParams) => build(r, p) }]),
);

/** 프리셋이 엔진에 요구하는 파일(GEN-002: 셋 다 있어야 쓸 수 있다). */
export const presetFiles = (p: Recipe) => ({ unet: p.unet, clip: p.clip, vae: p.vae });
