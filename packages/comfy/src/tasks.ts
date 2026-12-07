// EDIT-001: 작업별 편집 워크플로(출처 Lumen image_edit). 노드 id는 역할 이름이다(레이아웃 WF-001이 그대로 제목으로 쓴다).
import { fitArea, frameIn } from '@bitten/domain';
import { MODEL_PRESETS, type ModelPreset } from './templates.ts';

type Node = { class_type: string; inputs: Record<string, unknown> };
export type Graph = Record<string, Node>;
type Wire = [string, number];

interface ImageIn {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export interface EditParams {
  readonly prompt: string;
  readonly seed: number;
  /** 출력 크기(editSize, 32의 배수). */
  readonly width: number;
  readonly height: number;
  readonly source: ImageIn;
  readonly reference?: ImageIn;
  readonly prefix: string;
}

type Strategy = 'krea' | 'head' | 'body' | 'pose';

export interface TaskPreset {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  readonly lora: string;
  readonly needsReference: boolean;
  /** 사용자 지시가 꼭 있어야 하는가(교체·포즈는 고정 틀만으로 동작). */
  readonly needsPrompt: boolean;
  readonly steps: number;
  readonly nodes: readonly string[];
  build(p: EditParams): Graph;
}

const QWEN_NODES = ['TextEncodeQwenImage21', 'QwenImage21Cache', 'ManualSigmas', 'SamplerCustomAdvanced'];
const KREA_NODES = ['Krea2EditModelPatch', 'Krea2EditGroundedEncode'];

const PROMPTS = {
  head: 'head_swap: start with <image1> as the base image, keeping its lighting, environment, and background. remove the head from <image1> completely and replace it with the head from <image2>, strictly preserving the hair, eye color, nose structure from <image2>. copy the direction of the eye, head rotation, micro expressions from <image1>, high quality, sharp details, 4k',
  body: 'body_swap: start with <image1> as the base image, keeping its lighting, environment, and background. replace the body from <image1> with the body from <image2>, strictly preserving the clothing, body shape and proportions from <image2>. strictly replicate the exact pose, arm positions, leg positions, hand gestures, head rotation, eye direction and micro expressions from <image1>',
  pose: 'replace the pose of <image 2> with the pose of <image 1>. keep the character of <image 2>',
} as const;

/** 해상도에 따라 이동한 Qwen 2.1 시그마(Lumen sigmas와 같은 식). steps+1개, 1에서 0으로. */
export function qwenSigmas(width: number, height: number, steps: number): string {
  const tokens = (width * height) / 256;
  const shift = Math.exp(0.5 + (0.4 * (tokens - 256)) / (8192 - 256));
  const base = [1, 0.9375, 0.875, 0.75, 0.5, 0.25, 0];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const pos = (i * 6) / steps;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const sigma = (base[lo] ?? 0) + ((base[hi] ?? 0) - (base[lo] ?? 0)) * (pos - lo);
    return sigma === 0 ? 0 : shift / (shift + 1 / sigma - 1);
  }).join(',');
}

/** 불러오기 + 필요하면 크기 맞춤. 크기 맞춤 노드는 늘 둬서 배선이 한 모양이 되게 한다. */
function addImage(g: Graph, key: string, img: ImageIn, width: number, height: number): Wire {
  g[key] = { class_type: 'LoadImage', inputs: { image: img.name } };
  g[`${key}_scale`] = {
    class_type: 'ImageScale',
    inputs: { image: [key, 0], upscale_method: 'lanczos', width, height, crop: 'disabled' },
  };
  return [`${key}_scale`, 0];
}

function addPoseFrame(g: Graph, img: ImageIn, width: number, height: number): Wire {
  const f = frameIn(img.width, img.height, width, height);
  addImage(g, 'reference', img, f.width, f.height);
  if (f.width === width && f.height === height) return ['reference_scale', 0];
  g.reference_frame = {
    class_type: 'ImagePadForOutpaint',
    inputs: {
      image: ['reference_scale', 0],
      left: f.left,
      right: width - f.width - f.left,
      top: f.top,
      bottom: height - f.height - f.top,
      feathering: 0,
    },
  };
  return ['reference_frame', 0];
}

function loaders(g: Graph, r: ModelPreset, lora: string) {
  g.model = { class_type: 'UNETLoader', inputs: { unet_name: r.unet, weight_dtype: 'default' } };
  g.lora = { class_type: 'LoraLoaderModelOnly', inputs: { model: ['model', 0], lora_name: lora, strength_model: 1 } };
  g.clip = { class_type: 'CLIPLoader', inputs: { clip_name: r.clip, type: r.clipType } };
  g.vae = { class_type: 'VAELoader', inputs: { vae_name: r.vae } };
}

function output(g: Graph, p: EditParams) {
  g.decode = { class_type: 'VAEDecode', inputs: { samples: ['sampler', 0], vae: ['vae', 0] } };
  g.save = { class_type: 'SaveImage', inputs: { images: ['decode', 0], filename_prefix: p.prefix } };
}

function kreaGraph(t: TaskPreset, r: ModelPreset, p: EditParams): Graph {
  const g: Graph = {};
  loaders(g, r, t.lora);
  const src = addImage(g, 'source', p.source, p.width, p.height);
  g.source_latent = { class_type: 'VAEEncode', inputs: { pixels: src, vae: ['vae', 0] } };
  g.latent = { class_type: 'EmptySD3LatentImage', inputs: { width: p.width, height: p.height, batch_size: 1 } };
  g.patch = {
    class_type: 'Krea2EditModelPatch',
    inputs: {
      model: ['lora', 0],
      source_latent: ['source_latent', 0],
      vae: ['vae', 0],
      source_image: src,
      target_latent: ['latent', 0],
      fit_mode: 'fit',
      ref_boost: 4,
      ref_boost_a: 1,
    },
  };
  g.encode = {
    class_type: 'Krea2EditGroundedEncode',
    inputs: { clip: ['clip', 0], prompt: p.prompt, image: src, grounding_px: 768, system_prompt: '' },
  };
  if (p.reference) {
    const ref = addImage(g, 'reference', p.reference, ...dims(fitArea(p.reference.width, p.reference.height)));
    g.reference_latent = { class_type: 'VAEEncode', inputs: { pixels: ref, vae: ['vae', 0] } };
    Object.assign(g.patch.inputs, { source_latent_b: ['reference_latent', 0], source_image_b: ref });
    g.encode.inputs.image_b = ref;
  }
  // CFG 1이라 부정 조건은 비운다.
  g.negative = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['encode', 0] } };
  g.sampler = {
    class_type: 'KSampler',
    inputs: {
      model: ['patch', 0],
      seed: p.seed,
      steps: t.steps,
      cfg: 1,
      sampler_name: 'euler',
      scheduler: 'simple',
      positive: ['encode', 0],
      negative: ['negative', 0],
      latent_image: ['latent', 0],
      denoise: 1,
    },
  };
  output(g, p);
  return g;
}

const dims = (s: { width: number; height: number }) => [s.width, s.height] as const;

function qwenGraph(t: TaskPreset, kind: Exclude<Strategy, 'krea'>, r: ModelPreset, p: EditParams): Graph {
  const g: Graph = {};
  if (!p.reference) throw new Error(`${t.id} needs a reference image`);
  loaders(g, r, t.lora);
  g.cache = { class_type: 'QwenImage21Cache', inputs: { model: ['lora', 0], device: 'auto', dtype: 'default' } };
  const src = addImage(g, 'source', p.source, p.width, p.height);
  const ref =
    kind === 'pose'
      ? addPoseFrame(g, p.reference, p.width, p.height)
      : addImage(g, 'reference', p.reference, ...dims(fitArea(p.reference.width, p.reference.height)));
  const extra = p.prompt.trim();
  const prompt = extra
    ? `${PROMPTS[kind]}${kind === 'pose' ? '. ' : '\n'}Additional instruction: ${extra}`
    : PROMPTS[kind];
  // 포즈는 참고(포즈)가 image1, 나머지는 원본이 image1이다.
  const [image1, image2] = kind === 'pose' ? [ref, src] : [src, ref];
  g.encode = {
    class_type: 'TextEncodeQwenImage21',
    inputs: {
      clip: ['clip', 0],
      prompt,
      negative_prompt: '',
      resolution: 0,
      'images.image_1': image1,
      'images.image_2': image2,
      vae: ['vae', 0],
    },
  };
  g.latent = { class_type: 'EmptySD3LatentImage', inputs: { width: p.width, height: p.height, batch_size: 1 } };
  g.noise = { class_type: 'RandomNoise', inputs: { noise_seed: p.seed } };
  g.guider = { class_type: 'BasicGuider', inputs: { model: ['cache', 0], conditioning: ['encode', 0] } };
  g.sigmas = { class_type: 'ManualSigmas', inputs: { sigmas: qwenSigmas(p.width, p.height, t.steps) } };
  g.sampler_select = { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } };
  g.sampler = {
    class_type: 'SamplerCustomAdvanced',
    inputs: {
      noise: ['noise', 0],
      guider: ['guider', 0],
      sampler: ['sampler_select', 0],
      sigmas: ['sigmas', 0],
      latent_image: ['latent', 0],
    },
  };
  output(g, p);
  return g;
}

interface Def {
  id: string;
  label: string;
  strategy: Strategy;
  model: string;
  lora: string;
}

const DEFS: readonly Def[] = [
  {
    id: 'instruct-edit',
    label: '지시로 편집',
    strategy: 'krea',
    model: 'krea2-turbo',
    lora: 'krea2/classified/edit/krea2_identity_edit_v1_2_orign.safetensors',
  },
  {
    id: 'head-swap',
    label: '머리 교체',
    strategy: 'head',
    model: 'qwen-image-turbo',
    lora: 'qwen21/bfs_head_v1.1_qwen_2.1.safetensors',
  },
  {
    id: 'body-swap',
    label: '인물 전체 교체',
    strategy: 'body',
    model: 'qwen-image-turbo',
    lora: 'qwen21/bfs_body_swap_v1.0_qwen_2.1_3252381.safetensors',
  },
  {
    id: 'pose-edit',
    label: '포즈 바꾸기',
    strategy: 'pose',
    model: 'qwen-image-turbo',
    lora: 'qwen21/VNCCS_QI2_PoseStudioV2.safetensors',
  },
];

function toPreset(d: Def): TaskPreset {
  const recipe = MODEL_PRESETS[d.model];
  if (!recipe) throw new Error(`task ${d.id}: unknown model ${d.model}`);
  const t: TaskPreset = {
    id: d.id,
    label: d.label,
    model: d.model,
    lora: d.lora,
    needsReference: d.strategy !== 'krea',
    needsPrompt: d.strategy === 'krea',
    steps: recipe.steps,
    nodes: d.strategy === 'krea' ? KREA_NODES : QWEN_NODES,
    build: (p) => (d.strategy === 'krea' ? kreaGraph(t, recipe, p) : qwenGraph(t, d.strategy, recipe, p)),
  };
  return t;
}

export const TASKS: Record<string, TaskPreset> = Object.fromEntries(DEFS.map((d) => [d.id, toPreset(d)]));

/** 작업이 엔진에 요구하는 것: 모델 파일 + LoRA + 전용 노드(EDIT-001). */
export const taskFiles = (t: TaskPreset) => ({ lora: t.lora, nodes: t.nodes });
