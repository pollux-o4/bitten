// JOB-003: 저장소. 작업·에셋은 SQLite(node:sqlite), 이미지는 파일. 테스트는 같은 구현을 :memory:로 쓴다.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AssetDto, AssetLocation, CustomDto, JobDto } from '@bitten/contracts';

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
  /** ETA 기준점(처음 관측한 단계와 시각). */
  since?: { step: number; at: number };
}

export interface AssetRecord extends AssetDto {
  sha256?: string;
}

type AssetPatch = {
  [K in 'favorite' | 'name' | 'tags' | 'location' | 'trashedAt' | 'sourceId']?: AssetRecord[K] | undefined;
};

export interface EngineRecord {
  id: string;
  label: string;
  url: string;
  createdAt: number;
}

/** id로 찾고 만든 순으로 나열하는 문서 묶음(커스텀). */
interface Collection<T extends { id: string; createdAt: number }> {
  list(): T[];
  get(id: string): T | undefined;
  save(doc: T): void;
  remove(id: string): void;
}

export interface Store {
  customs: Collection<CustomDto>;
  engines: Collection<EngineRecord>;
  saveImage(id: string, bytes: Uint8Array): Promise<void>;
  readImage(id: string): Promise<Uint8Array | null>;
  removeImage(id: string): Promise<void>;
  listJobs(): JobRecord[];
  getJob(id: string): JobRecord | undefined;
  saveJob(job: JobRecord): void;
  listAssets(location?: AssetLocation): AssetRecord[];
  listExpiredTrash(cutoff: number): AssetRecord[];
  getAsset(id: string): AssetRecord | undefined;
  saveAsset(asset: AssetRecord): void;
  patchAsset(id: string, fields: AssetPatch): AssetRecord | undefined;
  deleteAsset(id: string): boolean;
  clearSourceId(sourceId: string): void;
  transaction<T>(fn: () => T): T;
  /** 작업이 바뀔 때마다 부른다(SSE, JOB-002). 해제 함수를 돌려준다. */
  subscribe(fn: () => void): () => void;
  close(): void;
}

interface ImageIo {
  save(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | null>;
  remove(id: string): Promise<void>;
}

function createSqliteStore(path: string, images: ImageIo): Store {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      location TEXT NOT NULL DEFAULT 'library',
      trashed_at INTEGER,
      sha256 TEXT,
      source_id TEXT,
      data TEXT NOT NULL
    );
  `);

  const cols = new Set((db.prepare('PRAGMA table_info(assets)').all() as Array<{ name: string }>).map((c) => c.name));
  const hadHidden = cols.has('hidden');
  if (!cols.has('location')) db.exec("ALTER TABLE assets ADD COLUMN location TEXT NOT NULL DEFAULT 'library'");
  if (!cols.has('trashed_at')) db.exec('ALTER TABLE assets ADD COLUMN trashed_at INTEGER');
  if (!cols.has('sha256')) db.exec('ALTER TABLE assets ADD COLUMN sha256 TEXT');
  if (!cols.has('source_id')) db.exec('ALTER TABLE assets ADD COLUMN source_id TEXT');

  if (hadHidden) {
    const now = Date.now();
    const rows = db.prepare('SELECT id, hidden, trashed_at, data FROM assets').all() as Array<{
      id: string;
      hidden: number;
      trashed_at: number | null;
      data: string;
    }>;
    const migrate = db.prepare('UPDATE assets SET location = ?, trashed_at = ?, source_id = ?, data = ? WHERE id = ?');
    for (const row of rows) {
      const parsed = JSON.parse(row.data) as Record<string, unknown>;
      const isTrash = row.hidden === 1 || parsed.hidden === true || parsed.location === 'trash';
      const location: AssetLocation = isTrash ? 'trash' : 'library';
      const trashedAt = isTrash
        ? typeof parsed.trashedAt === 'number'
          ? parsed.trashedAt
          : (row.trashed_at ?? now)
        : undefined;
      delete parsed.hidden;
      parsed.location = location;
      if (trashedAt !== undefined) parsed.trashedAt = trashedAt;
      else delete parsed.trashedAt;
      const sourceId = typeof parsed.sourceId === 'string' ? parsed.sourceId : null;
      migrate.run(location, trashedAt ?? null, sourceId, JSON.stringify(parsed), row.id);
    }
    // 옛 hidden 열은 NOT NULL·기본값 없음이라 남겨 두면 새 행 INSERT가 실패한다.
    db.exec('ALTER TABLE assets DROP COLUMN hidden');
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_assets_location_created ON assets (location, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assets_sha256 ON assets (sha256);
    CREATE INDEX IF NOT EXISTS idx_assets_source_id ON assets (source_id);
  `);

  const q = {
    jobs: db.prepare('SELECT data FROM jobs ORDER BY created_at DESC'),
    job: db.prepare('SELECT data FROM jobs WHERE id = ?'),
    putJob: db.prepare('INSERT OR REPLACE INTO jobs (id, created_at, data) VALUES (?, ?, ?)'),
    assets: db.prepare('SELECT data, sha256 FROM assets WHERE location = ? ORDER BY created_at DESC'),
    expiredTrash: db.prepare(
      "SELECT data, sha256 FROM assets WHERE location = 'trash' AND trashed_at IS NOT NULL AND trashed_at <= ?",
    ),
    asset: db.prepare('SELECT data, sha256 FROM assets WHERE id = ?'),
    putAsset: db.prepare(
      'INSERT OR REPLACE INTO assets (id, created_at, location, trashed_at, sha256, source_id, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    patchAsset: db.prepare('UPDATE assets SET location = ?, trashed_at = ?, source_id = ?, data = ? WHERE id = ?'),
    delAsset: db.prepare('DELETE FROM assets WHERE id = ?'),
    setSha256: db.prepare('UPDATE assets SET sha256 = ? WHERE id = ?'),
    bySourceId: db.prepare('SELECT id, data FROM assets WHERE source_id = ?'),
  };
  db.exec(
    'CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, created_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id))',
  );
  const d = {
    list: db.prepare('SELECT data FROM docs WHERE kind = ? ORDER BY created_at DESC'),
    get: db.prepare('SELECT data FROM docs WHERE kind = ? AND id = ?'),
    put: db.prepare('INSERT OR REPLACE INTO docs (kind, id, created_at, data) VALUES (?, ?, ?, ?)'),
    del: db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?'),
  };
  const collection = <T extends { id: string; createdAt: number }>(kind: string): Collection<T> => ({
    list: () => d.list.all(kind).map(parse<T>),
    get: (id) => {
      const row = d.get.get(kind, id);
      return row ? parse<T>(row) : undefined;
    },
    save: (doc) => void d.put.run(kind, doc.id, doc.createdAt, JSON.stringify(doc)),
    remove: (id) => void d.del.run(kind, id),
  });
  const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;
  const parseAsset = (row: unknown): AssetRecord => {
    const r = row as { data: string; sha256?: string | null };
    const asset = JSON.parse(r.data) as AssetRecord;
    if (r.sha256) asset.sha256 = r.sha256;
    return asset;
  };
  const listeners = new Set<() => void>();
  const pendingSha = new Map<string, string>();
  let inTx = false;

  const getAsset = (id: string): AssetRecord | undefined => {
    const row = q.asset.get(id);
    return row ? parseAsset(row) : undefined;
  };

  return {
    customs: collection<CustomDto>('custom'),
    engines: collection<EngineRecord>('engine'),
    saveImage: async (id, bytes) => {
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      await images.save(id, bytes);
      pendingSha.set(id, sha256);
      q.setSha256.run(sha256, id);
    },
    readImage: images.read,
    removeImage: images.remove,
    listJobs: () => q.jobs.all().map(parse<JobRecord>),
    getJob: (id) => {
      const row = q.job.get(id);
      return row ? parse<JobRecord>(row) : undefined;
    },
    saveJob: (job) => {
      q.putJob.run(job.id, job.createdAt, JSON.stringify(job));
      for (const fn of listeners) fn();
    },
    listAssets: (location = 'library') => q.assets.all(location).map(parseAsset),
    listExpiredTrash: (cutoff) => q.expiredTrash.all(cutoff).map(parseAsset),
    getAsset,
    saveAsset: (a) => {
      const sha256 = a.sha256 ?? pendingSha.get(a.id) ?? null;
      pendingSha.delete(a.id);
      const clean = { ...a };
      delete clean.sha256;
      q.putAsset.run(
        a.id,
        a.createdAt,
        a.location,
        a.trashedAt ?? null,
        sha256,
        a.sourceId ?? null,
        JSON.stringify(clean),
      );
    },
    patchAsset: (id, fields) => {
      const existing = getAsset(id);
      if (!existing) return undefined;
      const updated: AssetRecord = { ...existing };
      if (fields.favorite !== undefined) updated.favorite = fields.favorite;
      if (fields.name !== undefined) updated.name = fields.name;
      if (fields.tags !== undefined) updated.tags = fields.tags;
      if (fields.location !== undefined) updated.location = fields.location;
      if ('trashedAt' in fields) {
        if (fields.trashedAt === undefined) delete updated.trashedAt;
        else updated.trashedAt = fields.trashedAt;
      }
      if ('sourceId' in fields) {
        if (fields.sourceId === undefined) delete updated.sourceId;
        else updated.sourceId = fields.sourceId;
      }
      const clean = { ...updated };
      delete clean.sha256;
      q.patchAsset.run(
        updated.location,
        updated.trashedAt ?? null,
        updated.sourceId ?? null,
        JSON.stringify(clean),
        id,
      );
      return updated;
    },
    deleteAsset: (id) => q.delAsset.run(id).changes > 0,
    clearSourceId: (sourceId) => {
      const rows = q.bySourceId.all(sourceId) as Array<{ id: string; data: string }>;
      for (const row of rows) {
        const parsed = JSON.parse(row.data) as AssetRecord;
        delete parsed.sourceId;
        q.patchAsset.run(parsed.location, parsed.trashedAt ?? null, null, JSON.stringify(parsed), row.id);
      }
    },
    transaction: (fn) => {
      if (inTx) return fn();
      inTx = true;
      db.exec('BEGIN IMMEDIATE');
      try {
        const res = fn();
        db.exec('COMMIT');
        return res;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      } finally {
        inTx = false;
      }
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
    remove: async (id) => void images.delete(id),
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
    // 이미 없는 파일은 지워진 것으로 본다. 그렇지 않으면 그 행은 휴지통에서 영영 못 지운다.
    remove: async (id) => {
      await unlink(join(dir, `${id}.png`)).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e;
      });
    },
  });
  // 이전 JSON 저장소를 한 번 가져온다(JOB-003).
  const legacy = join(dir, 'assets.json');
  if (existsSync(legacy)) {
    const now = Date.now();
    for (const raw of JSON.parse(readFileSync(legacy, 'utf8')) as Array<AssetRecord & { hidden?: boolean }>) {
      const { hidden, ...rest } = raw;
      const location: AssetLocation = rest.location ?? (hidden ? 'trash' : 'library');
      store.saveAsset({
        ...rest,
        location,
        ...(location === 'trash' && rest.trashedAt === undefined ? { trashedAt: now } : {}),
      });
    }
    renameSync(legacy, `${legacy}.migrated`);
  }
  return store;
}
