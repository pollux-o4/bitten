// HOST-003: 엔진의 ComfyUI models 폴더에서 프리셋 파일 크기와 디스크 여유를 읽는다.
import { stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import type { StorageDto } from '@bitten/contracts';

interface PresetFiles {
  readonly id: string;
  readonly label: string;
  readonly unet: string;
  readonly clip: string;
  readonly vae: string;
}

/** ComfyUI가 같은 종류 파일을 찾는 폴더(새 이름 먼저). */
const FOLDERS = { unet: ['diffusion_models', 'unet'], clip: ['text_encoders', 'clip'], vae: ['vae'] } as const;

/** `amd=/a,nvidia=/b` → { amd: '/a', nvidia: '/b' } */
export function parseDirs(spec: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of (spec ?? '').split(',')) {
    const [id, dir] = entry.trim().split('=');
    if (id && dir) out[id] = dir;
  }
  return out;
}

const size = async (path: string) => {
  try {
    const s = await stat(path);
    return s.isFile() ? s.size : undefined;
  } catch {
    return undefined;
  }
};

async function find(roots: string[], kind: keyof typeof FOLDERS, name: string): Promise<number | undefined> {
  for (const root of roots)
    for (const folder of FOLDERS[kind]) {
      const n = await size(join(root, folder, name));
      if (n !== undefined) return n;
    }
  return undefined;
}

export async function readStorage(
  dirs: Record<string, string>,
  presets: readonly PresetFiles[],
  labels: Record<string, string>,
): Promise<StorageDto> {
  const roots = Object.values(dirs);
  const disks = (
    await Promise.all(
      Object.entries(dirs).map(async ([engine, dir]) => {
        try {
          const fs = await statfs(dir);
          return { engine, label: labels[engine] ?? engine, total: fs.blocks * fs.bsize, free: fs.bavail * fs.bsize };
        } catch {
          return undefined; // 폴더가 없거나 읽을 수 없다
        }
      }),
    )
  ).filter((d) => d !== undefined);
  const models = await Promise.all(
    presets.map(async (p) => {
      const sizes = await Promise.all((['unet', 'clip', 'vae'] as const).map((k) => find(roots, k, p[k])));
      const found = sizes.filter((n) => n !== undefined);
      return {
        id: p.id,
        label: p.label,
        bytes: found.reduce((a, b) => a + b, 0),
        missing: sizes.length - found.length,
      };
    }),
  );
  return { disks, models };
}
