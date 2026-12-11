// HOST-003: 엔진의 모델 파일과 쓸 수 있는 프리셋·편집 작업.
import type { ComfyPort } from '@bitten/domain';
import { TASKS } from '../tasks.ts';
import { MODEL_PRESETS, presetFiles } from '../templates.ts';
import type { ComfyClient } from './client.ts';

type LoaderInputSpec =
  | readonly [readonly string[], ...unknown[]]
  | readonly ['COMBO', { readonly options?: readonly string[] }, ...unknown[]];
type LoaderInfo = Record<string, { input?: { required?: Record<string, LoaderInputSpec> } }>;

const normPath = (p: string) => p.replaceAll('\\', '/');

const FOLDER_KINDS_MAX = 64;
const FOLDER_PATHS_MAX = 128;
/** HOST-003: 종류 하나에서 받는 파일 이름 상한. */
const MODEL_FILES_MAX = 2000;

/** 종류 폴더 기준 상대 경로만(절대 경로·`..`·NUL 없음), 1024자 이하. host가 폴더와 이어 붙여 읽으므로 밖으로 나가지 못하게. */
function isRelativeModelName(item: unknown): item is string {
  if (typeof item !== 'string' || !item || item.length > 1024 || item.includes('\0')) return false;
  if (item.startsWith('/') || item.startsWith('\\') || /^[A-Za-z]:/.test(item)) return false;
  return !item.split(/[\\/]/).some((seg) => seg === '..' || seg === '');
}

/** POSIX(`/x`)·Windows(`C:\\x`, `C:/x`) 절대 경로만, 1024자 이하, NUL 없음. */
function isAbsoluteModelPath(item: unknown): item is string {
  return (
    typeof item === 'string' &&
    item.length <= 1024 &&
    !item.includes('\0') &&
    (item.startsWith('/') || /^[A-Za-z]:[\\/]/.test(item))
  );
}

type ModelsPort = Pick<ComfyPort, 'models' | 'tasks' | 'listInputs' | 'folderPaths' | 'modelFiles'>;

export function createModels(client: ComfyClient): ModelsPort {
  const loaderFiles = async (node: string, input: string) => {
    const info = await client.json<LoaderInfo>(`/object_info/${node}`);
    const spec = info[node]?.input?.required?.[input];
    const files = Array.isArray(spec?.[0])
      ? spec[0]
      : spec?.[0] === 'COMBO' && Array.isArray(spec[1]?.options)
        ? spec[1].options
        : [];
    return new Set(files.filter((x): x is string => typeof x === 'string').map(normPath));
  };

  async function models(): Promise<readonly string[]> {
    const [unet, clip, vae] = await Promise.all([
      loaderFiles('UNETLoader', 'unet_name'),
      loaderFiles('CLIPLoader', 'clip_name'),
      loaderFiles('VAELoader', 'vae_name'),
    ]);
    return Object.values(MODEL_PRESETS)
      .filter((p) => {
        const f = presetFiles(p);
        return unet.has(normPath(f.unet)) && clip.has(normPath(f.clip)) && vae.has(normPath(f.vae));
      })
      .map((p) => p.id);
  }

  return {
    models,
    listInputs: async () => [...(await loaderFiles('LoadImage', 'image'))],

    async tasks(): Promise<readonly string[]> {
      const list = Object.values(TASKS);
      const [usable, loras, nodes] = await Promise.all([
        models(),
        loaderFiles('LoraLoaderModelOnly', 'lora_name'),
        Promise.all(
          [...new Set(list.flatMap((t) => t.nodes))].map(
            async (n) =>
              [n, n in (await client.json<Record<string, unknown>>(`/object_info/${n}`).catch(() => ({})))] as const,
          ),
        ),
      ]);
      const has = new Map(nodes);
      return list
        .filter((t) => usable.includes(t.model) && loras.has(normPath(t.lora)) && t.nodes.every((n) => has.get(n)))
        .map((t) => t.id);
    },

    async folderPaths(): Promise<Readonly<Record<string, readonly string[]>>> {
      const raw = await client.json<Record<string, unknown>>('/internal/folder_paths', AbortSignal.timeout(2000));
      const out: Record<string, readonly string[]> = {};
      let total = 0;
      // 엔진 응답은 신뢰하지 않는다: 종류·경로 수에 상한을 두고 절대 경로만 받는다(host 자원 보호).
      for (const [kind, value] of Object.entries(raw).slice(0, FOLDER_KINDS_MAX)) {
        if (!Array.isArray(value)) continue;
        // ComfyUI 버전에 따라 [경로...] 또는 [[경로...], [확장자...]] 형태가 온다.
        const paths = (Array.isArray(value[0]) ? value[0] : value)
          .filter(isAbsoluteModelPath)
          .slice(0, Math.max(0, FOLDER_PATHS_MAX - total))
          .map(normPath);
        total += paths.length;
        if (paths.length) out[kind] = paths;
      }
      return out;
    },

    async modelFiles(kind: string): Promise<readonly string[]> {
      const raw = await client.json<unknown>(`/models/${encodeURIComponent(kind)}`, AbortSignal.timeout(5000));
      if (!Array.isArray(raw)) throw new Error(`invalid /models/${kind}`);
      return raw.slice(0, MODEL_FILES_MAX).filter(isRelativeModelName);
    },
  };
}
