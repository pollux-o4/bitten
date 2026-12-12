import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AssetDto, AssetLocation } from '@bitten/contracts';

export interface AssetRecord extends AssetDto {
  sha256?: string;
}

type AssetPatch = {
  [K in 'favorite' | 'name' | 'tags' | 'location' | 'trashedAt' | 'sourceId']?: AssetRecord[K] | undefined;
};

export interface ImageIo {
  save(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | null>;
  remove(id: string): Promise<void>;
}

interface PendingAssetMove {
  record: AssetRecord;
  pendingLocation: AssetLocation;
}

export interface AssetTable {
  list(location?: AssetLocation): AssetRecord[];
  listByIds(ids: readonly string[]): AssetRecord[];
  listExpiredTrash(cutoff: number): AssetRecord[];
  listPending(): PendingAssetMove[];
  get(id: string): AssetRecord | undefined;
  put(record: AssetRecord, bytes?: Uint8Array): Promise<void>;
  hasSha256(sha256: string): boolean;
  /** ids를 원본으로 쓰는 다른 자산 수(비밀 폴더 제외). source_id 색인 O(k log n). */
  countChildren(ids: readonly string[]): number;
  patch(id: string, fields: AssetPatch): AssetRecord | undefined;
  setLocation(ids: readonly string[], location: AssetLocation, trashedAt?: number): void;
  setPendingLocation(ids: readonly string[], pendingLocation: AssetLocation | null): void;
  commitLocation(id: string, location: AssetLocation, trashedAt?: number): void;
  delete(id: string): boolean;
  clearSourceId(sourceId: string): void;
  removeImage(id: string): Promise<void>;
  sumSizeByLocation(): Record<AssetLocation, number>;
  /** 파일 바이트에서 정하는 칸(size·sha256)이 빈 옛 행을 채운다. 행마다 파일을 한 번만 읽는다. 비밀 폴더는 잠겨 있어 제외. */
  backfill(): Promise<void>;
  /** 나중에 계산한 해시를 기록한다(비어 있을 때만: 기록된 값이 정본). */
  setSha256(id: string, sha256: string): void;
}

/** 자산 바이트 해시의 정본 계산. */
export const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

function parseAsset(row: unknown): AssetRecord {
  const r = row as { data: string; sha256?: string | null };
  const asset = JSON.parse(r.data) as AssetRecord;
  if (r.sha256) asset.sha256 = r.sha256;
  return asset;
}

// 옛 스키마에 빠진 열을 추가한다(열 이름 → ALTER 문).
const ADDED_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  ['location', "ALTER TABLE assets ADD COLUMN location TEXT NOT NULL DEFAULT 'library'"],
  ['trashed_at', 'ALTER TABLE assets ADD COLUMN trashed_at INTEGER'],
  ['sha256', 'ALTER TABLE assets ADD COLUMN sha256 TEXT'],
  ['source_id', 'ALTER TABLE assets ADD COLUMN source_id TEXT'],
  ['pending_location', 'ALTER TABLE assets ADD COLUMN pending_location TEXT'],
  ['size', 'ALTER TABLE assets ADD COLUMN size INTEGER NOT NULL DEFAULT 0'],
];

function migrateAssetColumns(db: DatabaseSync): void {
  const cols = new Set((db.prepare('PRAGMA table_info(assets)').all() as Array<{ name: string }>).map((c) => c.name));
  for (const [name, sql] of ADDED_COLUMNS) if (!cols.has(name)) db.exec(sql);
  if (cols.has('hidden')) migrateHiddenColumn(db);
}

// hidden 행 하나를 location·trashedAt으로 옮긴다.
function migrateHiddenRow(row: { hidden: number; trashed_at: number | null; data: string }, now: number) {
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
  return { location, trashedAt: trashedAt ?? null, sourceId, data: JSON.stringify(parsed) };
}

function migrateHiddenColumn(db: DatabaseSync): void {
  const now = Date.now();
  const rows = db.prepare('SELECT id, hidden, trashed_at, data FROM assets').all() as Array<{
    id: string;
    hidden: number;
    trashed_at: number | null;
    data: string;
  }>;
  const migrate = db.prepare('UPDATE assets SET location = ?, trashed_at = ?, source_id = ?, data = ? WHERE id = ?');
  for (const row of rows) {
    const m = migrateHiddenRow(row, now);
    migrate.run(m.location, m.trashedAt, m.sourceId, m.data, row.id);
  }
  // 옛 hidden 열은 NOT NULL·기본값 없음이라 남겨 두면 새 행 INSERT가 실패한다.
  db.exec('ALTER TABLE assets DROP COLUMN hidden');
}

// 지정된 키만 덮어쓰고, 값이 undefined로 명시된 선택 키는 지운다.
function setOrDelete<K extends 'trashedAt' | 'sourceId'>(target: AssetRecord, fields: AssetPatch, key: K): void {
  if (!(key in fields)) return;
  if (fields[key] === undefined) delete target[key];
  else target[key] = fields[key] as AssetRecord[K];
}

function applyPatch(existing: AssetRecord, fields: AssetPatch): AssetRecord {
  const updated: AssetRecord = { ...existing };
  if (fields.favorite !== undefined) updated.favorite = fields.favorite;
  if (fields.name !== undefined) updated.name = fields.name;
  if (fields.tags !== undefined) updated.tags = fields.tags;
  if (fields.location !== undefined) updated.location = fields.location;
  setOrDelete(updated, fields, 'trashedAt');
  setOrDelete(updated, fields, 'sourceId');
  return updated;
}

export function createAssetTable(db: DatabaseSync, images: ImageIo): AssetTable {
  db.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      location TEXT NOT NULL DEFAULT 'library',
      trashed_at INTEGER,
      sha256 TEXT,
      source_id TEXT,
      pending_location TEXT,
      size INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL
    );
  `);

  migrateAssetColumns(db);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_assets_location_created ON assets (location, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assets_sha256 ON assets (sha256);
    CREATE INDEX IF NOT EXISTS idx_assets_source_id ON assets (source_id);
  `);

  const q = {
    list: db.prepare('SELECT data, sha256 FROM assets WHERE location = ? ORDER BY created_at DESC'),
    listByIds: db.prepare('SELECT data, sha256 FROM assets WHERE id IN (SELECT value FROM json_each(?))'),
    expiredTrash: db.prepare(
      "SELECT data, sha256 FROM assets WHERE location = 'trash' AND trashed_at IS NOT NULL AND trashed_at <= ?",
    ),
    listPending: db.prepare('SELECT data, sha256, pending_location FROM assets WHERE pending_location IS NOT NULL'),
    get: db.prepare('SELECT data, sha256 FROM assets WHERE id = ?'),
    hasSha256: db.prepare('SELECT 1 FROM assets WHERE sha256 = ? LIMIT 1'),
    countChildren: db.prepare(`
      SELECT COUNT(*) AS n FROM assets
      WHERE source_id IN (SELECT value FROM json_each(?1))
        AND id NOT IN (SELECT value FROM json_each(?1)) AND location <> 'vault'`),
    put: db.prepare(
      'INSERT OR REPLACE INTO assets (id, created_at, location, trashed_at, sha256, source_id, size, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ),
    patch: db.prepare('UPDATE assets SET location = ?, trashed_at = ?, source_id = ?, data = ? WHERE id = ?'),
    setPending: db.prepare('UPDATE assets SET pending_location = ? WHERE id IN (SELECT value FROM json_each(?))'),
    commitLocation: db.prepare(`
      UPDATE assets
      SET location = ?,
          trashed_at = ?,
          pending_location = NULL,
          data = CASE
            WHEN ? IS NULL THEN json_remove(json_set(data, '$.location', ?), '$.trashedAt')
            ELSE json_set(data, '$.location', ?, '$.trashedAt', ?)
          END
      WHERE id = ?
    `),
    setLocation: db.prepare(`
      UPDATE assets
      SET location = ?,
          trashed_at = ?,
          data = CASE
            WHEN ? IS NULL THEN json_remove(json_set(data, '$.location', ?), '$.trashedAt')
            ELSE json_set(data, '$.location', ?, '$.trashedAt', ?)
          END
      WHERE id IN (SELECT value FROM json_each(?)) AND location <> ?
    `),
    del: db.prepare('DELETE FROM assets WHERE id = ?'),
    bySourceId: db.prepare('SELECT id, data FROM assets WHERE source_id = ?'),
    sumSizeByLocation: db.prepare('SELECT location, COALESCE(SUM(size), 0) AS total FROM assets GROUP BY location'),
    unfilled: db.prepare(
      "SELECT id, size, sha256 FROM assets WHERE (size = 0 OR sha256 IS NULL) AND location != 'vault'",
    ),
    fill: db.prepare('UPDATE assets SET size = ?, sha256 = ? WHERE id = ?'),
    setSha256: db.prepare('UPDATE assets SET sha256 = ? WHERE id = ? AND sha256 IS NULL'),
  };

  const get = (id: string): AssetRecord | undefined => {
    const row = q.get.get(id);
    return row ? parseAsset(row) : undefined;
  };

  return {
    list: (location = 'library') => q.list.all(location).map(parseAsset),
    listByIds: (ids) => (ids.length === 0 ? [] : q.listByIds.all(JSON.stringify(ids)).map(parseAsset)),
    listExpiredTrash: (cutoff) => q.expiredTrash.all(cutoff).map(parseAsset),
    listPending: () =>
      (q.listPending.all() as Array<{ data: string; sha256?: string | null; pending_location: AssetLocation }>).map(
        (row) => ({
          record: parseAsset(row),
          pendingLocation: row.pending_location,
        }),
      ),
    get,
    put: async (record, bytes) => {
      let sha256 = record.sha256 ?? null;
      let size = 0;
      if (bytes) {
        sha256 = sha256Hex(bytes);
        size = bytes.length;
        await images.save(record.id, bytes);
      } else {
        const prev = db.prepare('SELECT size FROM assets WHERE id = ?').get(record.id) as { size: number } | undefined;
        size = prev?.size ?? 0;
      }
      const clean = { ...record };
      delete clean.sha256;
      q.put.run(
        record.id,
        record.createdAt,
        record.location,
        record.trashedAt ?? null,
        sha256,
        record.sourceId ?? null,
        size,
        JSON.stringify(clean),
      );
    },
    patch: (id, fields) => {
      const existing = get(id);
      if (!existing) return undefined;
      const updated = applyPatch(existing, fields);
      const clean = { ...updated };
      delete clean.sha256;
      q.patch.run(updated.location, updated.trashedAt ?? null, updated.sourceId ?? null, JSON.stringify(clean), id);
      return updated;
    },
    setLocation: (ids, location, trashedAt) => {
      if (ids.length === 0) return;
      const ts = trashedAt ?? null;
      q.setLocation.run(location, ts, ts, location, location, ts, JSON.stringify(ids), location);
    },
    setPendingLocation: (ids, pendingLocation) => {
      if (ids.length === 0) return;
      q.setPending.run(pendingLocation, JSON.stringify(ids));
    },
    commitLocation: (id, location, trashedAt) => {
      const ts = trashedAt ?? null;
      q.commitLocation.run(location, ts, ts, location, location, ts, id);
    },
    delete: (id) => q.del.run(id).changes > 0,
    clearSourceId: (sourceId) => {
      const rows = q.bySourceId.all(sourceId) as Array<{ id: string; data: string }>;
      for (const row of rows) {
        const parsed = JSON.parse(row.data) as AssetRecord;
        delete parsed.sourceId;
        q.patch.run(parsed.location, parsed.trashedAt ?? null, null, JSON.stringify(parsed), row.id);
      }
    },
    removeImage: images.remove,
    hasSha256: (sha256) => Boolean(q.hasSha256.get(sha256)),
    countChildren: (ids) => Number((q.countChildren.get(JSON.stringify(ids)) as { n: number }).n),
    sumSizeByLocation: () => {
      const totals: Record<AssetLocation, number> = { library: 0, trash: 0, vault: 0 };
      const rows = q.sumSizeByLocation.all() as Array<{ location: string; total: number }>;
      for (const row of rows) {
        if (row.location === 'library' || row.location === 'trash' || row.location === 'vault') {
          totals[row.location] = row.total;
        }
      }
      return totals;
    },
    backfill: async () => {
      const rows = q.unfilled.all() as Array<{ id: string; size: number; sha256: string | null }>;
      for (const row of rows) {
        const bytes = await images.read(row.id);
        if (!bytes?.length) continue;
        q.fill.run(row.size || bytes.length, row.sha256 ?? sha256Hex(bytes), row.id);
      }
    },
    setSha256: (id, sha256) => {
      q.setSha256.run(sha256, id);
    },
  };
}
