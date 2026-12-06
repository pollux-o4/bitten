// 저장소 경계: 메모리(테스트)와 파일(로컬 영속화) 구현을 제공한다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { AssetDto, JobDto } from '@bitten/contracts';

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
}

export interface AssetRecord extends AssetDto {
  hidden: boolean;
}

export interface Store {
  saveImage(id: string, bytes: Uint8Array): Promise<void>;
  readImage(id: string): Promise<Uint8Array | null>;
  listJobs(): JobRecord[];
  getJob(id: string): JobRecord | undefined;
  saveJob(job: JobRecord): void;
  listAssets(includeHidden?: boolean): AssetRecord[];
  getAsset(id: string): AssetRecord | undefined;
  saveAsset(asset: AssetRecord): void;
}

function createBaseStore(
  initialAssets: AssetRecord[],
  onAssetSave: (assets: AssetRecord[]) => void,
  saveImage: (id: string, bytes: Uint8Array) => Promise<void>,
  readImage: (id: string) => Promise<Uint8Array | null>,
): Store {
  const jobs = new Map<string, JobRecord>();
  const assets = new Map<string, AssetRecord>(initialAssets.map((a) => [a.id, a]));

  return {
    saveImage,
    readImage,
    listJobs: () => [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt),
    getJob: (id) => jobs.get(id),
    saveJob: (job) => {
      jobs.set(job.id, job);
    },
    listAssets: (includeHidden = false) =>
      [...assets.values()].filter((a) => includeHidden || !a.hidden).sort((a, b) => b.createdAt - a.createdAt),
    getAsset: (id) => assets.get(id),
    saveAsset: (asset) => {
      assets.set(asset.id, asset);
      onAssetSave([...assets.values()]);
    },
  };
}

/** 테스트용 메모리 저장소. */
export function createMemoryStore(): Store {
  const images = new Map<string, Uint8Array>();
  return createBaseStore(
    [],
    () => {},
    async (id, bytes) => {
      images.set(id, bytes);
    },
    async (id) => images.get(id) ?? null,
  );
}

/** 로컬 디스크 저장소(BITTEN_DATA_DIR 또는 data/). */
export function createFileStore(dir = process.env.BITTEN_DATA_DIR ?? resolve(process.cwd(), 'data')): Store {
  mkdirSync(dir, { recursive: true });
  const assetsPath = join(dir, 'assets.json');
  let initial: AssetRecord[] = [];
  try {
    initial = JSON.parse(readFileSync(assetsPath, 'utf8')) as AssetRecord[];
  } catch {
    initial = [];
  }

  return createBaseStore(
    initial,
    (all) => writeFileSync(assetsPath, JSON.stringify(all, null, 2)),
    async (id, bytes) => {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${id}.png`), bytes);
    },
    async (id) => {
      try {
        return await readFile(join(dir, `${id}.png`));
      } catch {
        return null;
      }
    },
  );
}
