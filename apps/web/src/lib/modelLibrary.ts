// HOST-003: 모델 화면의 표시 규칙. 종류 이름은 ComfyUI 폴더 이름이 원본이고 라벨만 화면이 정한다.
import { type ModelFileDto, splitModelName } from '@bitten/contracts';
import { t } from '@bitten/ui';

/** ComfyUI 폴더 이름 → 화면 라벨. 모르는 종류는 폴더 이름 그대로. */
const KIND_LABELS: Readonly<Record<string, string>> = {
  checkpoints: t('models.kind.checkpoints'),
  diffusion_models: t('models.kind.diffusionModels'),
  unet: t('models.kind.unet'),
  unet_gguf: t('models.kind.unetGguf'),
  text_encoders: t('models.kind.textEncoders'),
  clip: t('models.kind.clip'),
  clip_gguf: t('models.kind.clipGguf'),
  vae: 'VAE',
  loras: 'LoRA',
  controlnet: 'ControlNet',
  upscale_models: t('models.kind.upscaleModels'),
  latent_upscale_models: t('models.kind.latentUpscaleModels'),
  embeddings: t('models.kind.embeddings'),
  clip_vision: 'CLIP Vision',
  style_models: t('models.kind.styleModels'),
  hypernetworks: t('models.kind.hypernetworks'),
  vae_approx: t('models.kind.vaeApprox'),
  audio_encoders: t('models.kind.audioEncoders'),
  model_patches: t('models.kind.modelPatches'),
};
export const kindLabel = (kind: string) => KIND_LABELS[kind] ?? kind;

export interface ModelRow {
  readonly key: string;
  /** 파일 이름(폴더 뺀 것). */
  readonly base: string;
  /** 종류 폴더 안의 하위 폴더. 없으면 ''. */
  readonly dir: string;
  readonly bytes?: number;
  /** 일부 엔진만 이 파일을 볼 때 그 엔진 라벨들. 모두 보면 ''. */
  readonly only: string;
}

/** 긴 경로는 끝 두 조각만(`…/GenRel/comfyui-amd/models` → `comfyui-amd/models`). 구분자는 / 와 \\ 둘 다. */
export function shortPath(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length <= 2 ? path : parts.slice(-2).join('/');
}

/** 파일 하나 → 화면 줄. 엔진이 둘 이상이고 일부만 볼 때만 엔진 라벨을 단다. */
export function toRow(f: ModelFileDto, engineLabels: Readonly<Record<string, string>>): ModelRow {
  const engineCount = Object.keys(engineLabels).length;
  const { dir, base } = splitModelName(f.name);
  return {
    key: `${f.kind}:${f.engines.join(',')}:${f.name}`,
    dir,
    base,
    ...(f.bytes === undefined ? {} : { bytes: f.bytes }),
    only:
      engineCount > 1 && f.engines.length < engineCount ? f.engines.map((e) => engineLabels[e] ?? e).join(' · ') : '',
  };
}

/** 대부분의 파일이 이 확장자라 이름에서 빼고, 다른 확장자만 이름에 남긴다(차이 나는 정보만 보인다). */
const COMMON_EXT = /\.safetensors$/i;
/**
 * 표시용 이름 조각. `_ - .` 뒤에서만 줄을 바꿀 수 있게 나눈다(단어 중간에서 끊지 않는다).
 * 예: `qwen3.5_9b_int8.safetensors` → ['qwen3.', '5_', '9b_', 'int8']
 */
export function nameParts(base: string): string[] {
  return base.replace(COMMON_EXT, '').match(/[^_\-.]+[_\-.]*|[_\-.]+/g) ?? [base];
}
