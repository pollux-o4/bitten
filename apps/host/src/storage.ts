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

type Kind = keyof typeof FOLDERS;
const KINDS = Object.keys(FOLDERS) as Kind[];

/** 첫 번째로 찾은 위치의 크기. 프리셋끼리 같은 파일(vae 등)을 나누므로 요청 안에서 kind/name 단위로 기억한다. */
function finder(roots: readonly string[]) {
  const memo = new Map<string, Promise<number | undefined>>();
  const search = async (kind: Kind, name: string) => {
    for (const root of roots)
      for (const folder of FOLDERS[kind]) {
        const n = await size(join(root, folder, name));
        if (n !== undefined) return n;
      }
    return undefined;
  };
  return (kind: Kind, name: string) => {
    const key = `${kind}/${name}`;
    const hit = memo.get(key) ?? search(kind, name);
    memo.set(key, hit);
    return hit;
  };
}

/** 폴더마다 디스크를 읽고, 같은 장치(stat.dev)는 한 칸으로 합친다(엔진 라벨을 잇는다). */
async function readDisks(dirs: Record<string, string>, labels: Record<string, string>): Promise<StorageDto['disks']> {
  const read = await Promise.all(
    Object.entries(dirs).map(async ([engine, dir]) => {
      try {
        const [st, fs] = await Promise.all([stat(dir), statfs(dir)]);
        return {
          dev: st.dev,
          engine,
          label: labels[engine] ?? engine,
          total: fs.blocks * fs.bsize,
          free: fs.bavail * fs.bsize,
        };
      } catch {
        return undefined; // 폴더가 없거나 읽을 수 없다
      }
    }),
  );
  const byDev = new Map<number, StorageDto['disks'][number]>();
  for (const d of read) {
    if (!d) continue;
    const { dev, ...disk } = d;
    const seen = byDev.get(dev);
    if (seen) seen.label = `${seen.label} · ${disk.label}`;
    else byDev.set(dev, disk);
  }
  return [...byDev.values()];
}

/** 시간: 프리셋 P·종류 3·폴더 R일 때 서로 다른 파일 F개만 stat → O(F·R). */
export async function readStorage(
  dirs: Record<string, string>,
  presets: readonly PresetFiles[],
  labels: Record<string, string>,
): Promise<StorageDto> {
  const find = finder([...new Set(Object.values(dirs))]);
  const [disks, models] = await Promise.all([
    readDisks(dirs, labels),
    Promise.all(
      presets.map(async (p) => {
        const sizes = await Promise.all(KINDS.map((k) => find(k, p[k])));
        const found = sizes.filter((n) => n !== undefined);
        return {
          id: p.id,
          label: p.label,
          bytes: found.reduce((a, b) => a + b, 0),
          missing: sizes.length - found.length,
        };
      }),
    ),
  ]);
  return { disks, models };
}
