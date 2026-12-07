// HOST-003: 엔진이 가진 모델 파일을 종류별로 묶어 설정 화면에 보인다. 종류 이름은 ComfyUI 폴더 이름이 원본이고 라벨만 화면이 정한다.
import type { ModelFileDto } from '@bitten/contracts';

/** ComfyUI 폴더 이름 → 화면 라벨. 모르는 종류는 폴더 이름 그대로. */
const KIND_LABELS: Readonly<Record<string, string>> = {
  checkpoints: '체크포인트',
  diffusion_models: '디퓨전 모델',
  unet: '디퓨전 모델(unet)',
  unet_gguf: '디퓨전 모델(GGUF)',
  text_encoders: '텍스트 인코더',
  clip: '텍스트 인코더(clip)',
  clip_gguf: '텍스트 인코더(GGUF)',
  vae: 'VAE',
  loras: 'LoRA',
  controlnet: 'ControlNet',
  upscale_models: '업스케일',
  latent_upscale_models: '잠재 업스케일',
  embeddings: '임베딩',
  clip_vision: 'CLIP Vision',
  style_models: '스타일 모델',
  hypernetworks: '하이퍼네트워크',
  vae_approx: '미리보기 VAE',
  audio_encoders: '오디오 인코더',
  model_patches: '모델 패치',
};
export const kindLabel = (kind: string) => KIND_LABELS[kind] ?? kind;

interface ModelRow {
  readonly key: string;
  /** 파일 이름(폴더 뺀 것). */
  readonly base: string;
  /** 종류 폴더 안의 하위 폴더. 없으면 ''. */
  readonly dir: string;
  readonly bytes?: number;
  /** 일부 엔진만 이 파일을 볼 때 그 엔진 라벨들. 모두 보면 ''. */
  readonly only: string;
}
export interface ModelGroup {
  readonly kind: string;
  readonly label: string;
  readonly bytes: number;
  /** 크기를 모르는 파일 수(엔진이 다른 기기). */
  readonly unknown: number;
  readonly rows: readonly ModelRow[];
}

const split = (name: string) => {
  const at = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  return at < 0 ? { dir: '', base: name } : { dir: name.slice(0, at), base: name.slice(at + 1) };
};
/** 긴 경로는 끝 두 조각만(`…/GenRel/comfyui-amd/models` → `comfyui-amd/models`). 구분자는 / 와 \\ 둘 다. */
export function shortPath(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length <= 2 ? path : parts.slice(-2).join('/');
}
const bigFirst = (a?: number, b?: number) => (b ?? -1) - (a ?? -1);

/** 종류별로 묶고 큰 것부터. 시간 O(n log n), 공간 O(n). */
export function groupModels(
  models: readonly ModelFileDto[],
  engineLabels: Readonly<Record<string, string>>,
): ModelGroup[] {
  const engineCount = Object.keys(engineLabels).length;
  const byKind = new Map<string, ModelFileDto[]>();
  for (const m of models) {
    const list = byKind.get(m.kind);
    if (list) list.push(m);
    else byKind.set(m.kind, [m]);
  }
  return [...byKind]
    .map(([kind, files]) => ({
      kind,
      label: kindLabel(kind),
      bytes: files.reduce((sum, f) => sum + (f.bytes ?? 0), 0),
      unknown: files.filter((f) => f.bytes === undefined).length,
      rows: files
        .sort((a, b) => bigFirst(a.bytes, b.bytes) || a.name.localeCompare(b.name))
        .map((f) => ({
          key: `${f.engines.join(',')}:${f.name}`,
          ...split(f.name),
          ...(f.bytes === undefined ? {} : { bytes: f.bytes }),
          only:
            engineCount > 1 && f.engines.length < engineCount
              ? f.engines.map((e) => engineLabels[e] ?? e).join(' · ')
              : '',
        })),
    }))
    .sort((a, b) => b.bytes - a.bytes || b.rows.length - a.rows.length);
}

/**
 * 이름·하위 폴더·종류 라벨로 거른다(대소문자 무시). 빈 검색어는 그대로. 합계·개수는 남은 줄 기준으로 다시 센다.
 * 시간 O(n), 정렬은 groupModels 결과를 그대로 둔다.
 */
export function filterGroups(groups: readonly ModelGroup[], query: string): ModelGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...groups];
  return groups.flatMap((g) => {
    const kindHit = g.label.toLowerCase().includes(q) || g.kind.toLowerCase().includes(q);
    const rows = kindHit ? g.rows : g.rows.filter((r) => `${r.dir}/${r.base}`.toLowerCase().includes(q));
    if (!rows.length) return [];
    return [
      {
        ...g,
        rows,
        bytes: rows.reduce((sum, r) => sum + (r.bytes ?? 0), 0),
        unknown: rows.filter((r) => r.bytes === undefined).length,
      },
    ];
  });
}
