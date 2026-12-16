// HOST-003
import { type ModelFileDto, splitModelName } from '@bitten/contracts';
import { t } from '@bitten/ui';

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
  readonly base: string;
  readonly dir: string;
  readonly bytes?: number;
  readonly only: string;
}

export function shortPath(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length <= 2 ? path : parts.slice(-2).join('/');
}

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
// `_ - .` 뒤에서만 줄을 바꿀 수 있게 나눈다.
export function nameParts(base: string): string[] {
  return base.replace(COMMON_EXT, '').match(/[^_\-.]+[_\-.]*|[_\-.]+/g) ?? [base];
}
