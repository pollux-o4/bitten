// HOST-003: 저장소 현황 파사드 — 모델 폴더 해석, 디스크 여유, 모델 목록(model-inventory)을 한 응답으로 묶는다.
import { stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import type { DiskDto, ModelFileDto, ModelRootDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { limited } from './concurrency.ts';
import { type ModelFolders, readModels, STANDARD_FOLDERS } from './model-inventory.ts';

export type { ModelFolders };

function foldersFromRoot(root: string): ModelFolders {
  const out: Record<string, readonly string[]> = {};
  for (const name of STANDARD_FOLDERS) out[name] = [join(root, name)];
  return out;
}

/** override가 있으면 표준 하위폴더로 구성하고, 없으면 엔진에서 폴더 목록을 받는다. */
export async function resolveModelFolders(
  engines: readonly ComfyPort[],
  override: Record<string, string>,
): Promise<Record<string, ModelFolders>> {
  const entries = await Promise.all(
    engines.map(async (engine) => {
      const root = override[engine.id];
      if (root) return [engine.id, foldersFromRoot(root)] as const;
      try {
        return [engine.id, await engine.folderPaths()] as const;
      } catch {
        return undefined; // 연결 실패한 엔진은 제외
      }
    }),
  );
  return Object.fromEntries(entries.filter((e): e is readonly [string, ModelFolders] => e !== undefined));
}

/** `a=/x,b=/y` → { a: '/x', b: '/y' } */
export function parseDirs(spec: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of (spec ?? '').split(',')) {
    const eq = entry.indexOf('=');
    if (eq === -1) continue;
    const id = entry.slice(0, eq).trim();
    const dir = entry.slice(eq + 1).trim();
    if (id && dir) out[id] = dir;
  }
  return out;
}

const DISK_CONCURRENCY = 8;

/** 엔진별 존재하는 모든 폴더의 디스크를 읽고, 같은 장치(stat.dev)는 한 칸으로 합친다(엔진 라벨을 잇는다). */
async function readDisks(dirs: Record<string, ModelFolders>, labels: Record<string, string>): Promise<DiskDto[]> {
  const tasks = Object.entries(dirs).flatMap(([engine, folders]) => {
    const candidates = [...new Set(Object.values(folders).flat())];
    return candidates.map((dir) => async () => {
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
        return undefined;
      }
    });
  });
  const read = await limited(tasks, DISK_CONCURRENCY);
  const byDev = new Map<number, { disk: DiskDto; engines: Set<string> }>();
  for (const d of read) {
    if (!d) continue;
    const { dev, ...disk } = d;
    const seen = byDev.get(dev);
    if (seen) {
      if (!seen.engines.has(disk.engine)) {
        seen.engines.add(disk.engine);
        seen.disk.label = `${seen.disk.label} · ${disk.label}`;
      }
    } else {
      byDev.set(dev, { disk, engines: new Set([disk.engine]) });
    }
  }
  return [...byDev.values()].map((v) => v.disk);
}

/** 한 번 읽은 저장소 전체. 응답 모양(요약·종류·쪽)은 model-catalog가 만든다. */
export interface StorageScan {
  readonly disks: DiskDto[];
  readonly roots: ModelRootDto[];
  readonly models: ModelFileDto[];
  readonly unreadable: string[];
  readonly truncated: boolean;
}

export async function readStorage(
  engines: readonly ComfyPort[],
  dirs: Record<string, ModelFolders>,
  labels: Record<string, string>,
): Promise<StorageScan> {
  const [disks, models] = await Promise.all([readDisks(dirs, labels), readModels(engines, dirs)]);
  return { disks, ...models };
}
