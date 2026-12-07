// JOB-003: 저장소. 작업·에셋은 SQLite(node:sqlite), 이미지는 파일. 테스트는 같은 구현을 :memory:로 쓴다.
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AssetDto, JobDto } from '@bitten/contracts';

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
  /** ETA 기준점(처음 관측한 단계와 시각). */
  since?: { step: number; at: number };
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
  /** 작업이 바뀔 때마다 부른다(SSE, JOB-002). 해제 함수를 돌려준다. */
  subscribe(fn: () => void): () => void;
  close(): void;
}

interface ImageIo {
  save(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | null>;
}

function createSqliteStore(path: string, images: ImageIo): Store {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL, data TEXT NOT NULL);
  `);
  const q = {
    jobs: db.prepare('SELECT data FROM jobs ORDER BY created_at DESC'),
    job: db.prepare('SELECT data FROM jobs WHERE id = ?'),
    putJob: db.prepare('INSERT OR REPLACE INTO jobs (id, created_at, data) VALUES (?, ?, ?)'),
    assets: db.prepare('SELECT data FROM assets WHERE hidden <= ? ORDER BY created_at DESC'),
    asset: db.prepare('SELECT data FROM assets WHERE id = ?'),
    putAsset: db.prepare('INSERT OR REPLACE INTO assets (id, created_at, hidden, data) VALUES (?, ?, ?, ?)'),
  };
  const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;
  const listeners = new Set<() => void>();

  return {
    saveImage: images.save,
    readImage: images.read,
    listJobs: () => q.jobs.all().map(parse<JobRecord>),
    getJob: (id) => {
      const row = q.job.get(id);
      return row ? parse<JobRecord>(row) : undefined;
    },
    saveJob: (job) => {
      q.putJob.run(job.id, job.createdAt, JSON.stringify(job));
      for (const fn of listeners) fn();
    },
    listAssets: (includeHidden = false) => q.assets.all(includeHidden ? 1 : 0).map(parse<AssetRecord>),
    getAsset: (id) => {
      const row = q.asset.get(id);
      return row ? parse<AssetRecord>(row) : undefined;
    },
    saveAsset: (a) => {
      q.putAsset.run(a.id, a.createdAt, a.hidden ? 1 : 0, JSON.stringify(a));
    },
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close: () => db.close(),
  };
}

/** 테스트용: :memory: DB + 메모리 이미지. */
export function createMemoryStore(): Store {
  const images = new Map<string, Uint8Array>();
  return createSqliteStore(':memory:', {
    save: async (id, bytes) => void images.set(id, bytes),
    read: async (id) => images.get(id) ?? null,
  });
}

/** 로컬 디스크 저장소: `<dir>/bitten.db` + `<dir>/<assetId>.png`. */
export function createFileStore(dir: string): Store {
  mkdirSync(dir, { recursive: true });
  const store = createSqliteStore(join(dir, 'bitten.db'), {
    save: (id, bytes) => writeFile(join(dir, `${id}.png`), bytes),
    read: async (id) => {
      try {
        return new Uint8Array(await readFile(join(dir, `${id}.png`)));
      } catch {
        return null;
      }
    },
  });
  // 이전 JSON 저장소를 한 번 가져온다(JOB-003).
  const legacy = join(dir, 'assets.json');
  if (existsSync(legacy)) {
    for (const a of JSON.parse(readFileSync(legacy, 'utf8')) as AssetRecord[]) store.saveAsset(a);
    renameSync(legacy, `${legacy}.migrated`);
  }
  return store;
}
