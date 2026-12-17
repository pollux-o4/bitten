import type { DatabaseSync } from 'node:sqlite';

export interface Collection<T extends { id: string; createdAt: number }> {
  list(): T[];
  whereJson(path: string, value: string | number): T[];
  whereJsonIn(path: string, values: readonly (string | number)[]): T[];
  hasJson(path: string, value: string | number): boolean;
  countJson(path: string, value: string | number): number;
  ids(): string[];
  get(id: string): T | undefined;
  save(doc: T): void;
  remove(id: string): void;
  keep(count: number): void;
}

export function createDocCollectionFactory(db: DatabaseSync) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, created_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id))',
  );
  const d = {
    list: db.prepare('SELECT data FROM docs WHERE kind = ? ORDER BY created_at DESC'),
    whereJson: db.prepare(
      'SELECT data FROM docs WHERE kind = ? AND json_extract(data, ?) = ? ORDER BY created_at DESC',
    ),
    whereJsonIn: db.prepare(
      'SELECT data FROM docs WHERE kind = ? AND json_extract(data, ?) IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC',
    ),
    hasJson: db.prepare('SELECT 1 FROM docs WHERE kind = ? AND json_extract(data, ?) = ? LIMIT 1'),
    countJson: db.prepare('SELECT COUNT(*) AS count FROM docs WHERE kind = ? AND json_extract(data, ?) = ?'),
    ids: db.prepare('SELECT id FROM docs WHERE kind = ? ORDER BY created_at DESC'),
    get: db.prepare('SELECT data FROM docs WHERE kind = ? AND id = ?'),
    put: db.prepare('INSERT OR REPLACE INTO docs (kind, id, created_at, data) VALUES (?, ?, ?, ?)'),
    del: db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?'),
    keep: db.prepare(
      'DELETE FROM docs WHERE kind = ?1 AND id NOT IN (SELECT id FROM docs WHERE kind = ?1 ORDER BY created_at DESC LIMIT ?2)',
    ),
  };
  const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;

  return <T extends { id: string; createdAt: number }>(kind: string): Collection<T> => ({
    list: () => d.list.all(kind).map(parse<T>),
    whereJson: (path, value) => d.whereJson.all(kind, path, value).map(parse<T>),
    whereJsonIn: (path, values) =>
      values.length === 0 ? [] : d.whereJsonIn.all(kind, path, JSON.stringify(values)).map(parse<T>),
    hasJson: (path, value) => d.hasJson.get(kind, path, value) !== undefined,
    countJson: (path, value) => (d.countJson.get(kind, path, value) as { count: number }).count,
    ids: () => d.ids.all(kind).map((row) => (row as { id: string }).id),
    get: (id) => {
      const row = d.get.get(kind, id);
      return row ? parse<T>(row) : undefined;
    },
    save: (doc) => void d.put.run(kind, doc.id, doc.createdAt, JSON.stringify(doc)),
    remove: (id) => void d.del.run(kind, id),
    keep: (count) => void d.keep.run(kind, count),
  });
}
