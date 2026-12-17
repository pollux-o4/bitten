// JOB-003
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AssetLocation, CustomDto, JobDto, SealKeyDto } from '@bitten/contracts';
import type { WorkflowReading } from '@bitten/domain';
import { type AssetRecord, type AssetTable, createAssetTable, type ImageIo } from './asset-table.ts';
import type { PushSubscriptionRecord, VapidKeyRecord } from './push/records.ts';
import type {
  AuditRecord,
  ChannelRecord,
  CommentRecord,
  DmKeyRecord,
  InviteRecord,
  LikeRecord,
  MemberRecord,
  MessageRecord,
  PasskeyRecord,
  ProfileRecord,
  SealedRecord,
  ShareConfig,
  SharedImageRecord,
  SharedItemRecord,
} from './share-records.ts';

export { type AssetRecord, sha256Hex } from './asset-table.ts';

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
  since?: { step: number; at: number };
  /** SHARE-008: 참여자 실행이면 결과를 이 공개키로 봉인한다(갤러리에 넣지 않음). */
  sealTo?: SealKeyDto;
}

export interface EngineRecord {
  id: string;
  label: string;
  url: string;
  createdAt: number;
}

type ImportCursorRecord = { id: string; createdAt: number; cursor: string };

interface Collection<T extends { id: string; createdAt: number }> {
  list(): T[];
  ids(): string[];
  get(id: string): T | undefined;
  save(doc: T): void;
  remove(id: string): void;
  keep(count: number): void;
}

interface VaultDoc {
  id: string;
  createdAt: number;
  pinSalt?: string;
  pinWrappedKey?: string;
  recoverySalt?: string;
  recoveryWrappedKey?: string;
  count?: number;
  retryAt?: number;
}

interface InputUploadRecord {
  readonly id: string;
  readonly createdAt: number;
  readonly name: string;
}

interface ModelLinksRecord {
  id: string;
  createdAt: number;
  links: Record<string, string>;
}

export interface AssistRecord {
  id: string;
  createdAt: number;
  enabled: boolean;
  activeId?: string;
  url?: string;
  key?: string;
  model?: string;
}

export interface AssistLinkRecord {
  id: string;
  createdAt: number;
  name: string;
  url: string;
  key?: string;
  model?: string;
}

/** firstImageAt은 한 번 정하면 바꾸지 않는다(체험 재시작 방지). */
export interface PlanRecord {
  id: string;
  createdAt: number;
  license?: string;
  firstImageAt?: number;
  /** 시계 되돌림 방지용 최근 시각. */
  seenAt?: number;
  reportConsent: 'unasked' | 'granted' | 'denied';
}

export interface Store {
  customs: Collection<CustomDto>;
  engines: Collection<EngineRecord>;
  engineSeeds: Collection<{ id: string; createdAt: number }>;
  vault: Collection<VaultDoc>;
  inputUploads: Collection<InputUploadRecord>;
  importCursors: Collection<ImportCursorRecord>;
  officialManifests: Collection<{ id: string; createdAt: number; hashes: Record<string, string> }>;
  modelLinks: Collection<ModelLinksRecord>;
  assist: Collection<AssistRecord>;
  assistLinks: Collection<AssistLinkRecord>;
  plan: Collection<PlanRecord>;
  readings: Collection<{ id: string; createdAt: number; reading: WorkflowReading }>;
  shareInvites: Collection<InviteRecord>;
  shareMembers: Collection<MemberRecord>;
  shareAudit: Collection<AuditRecord>;
  shareConfig: Collection<ShareConfig>;
  sharePasskeys: Collection<PasskeyRecord>;
  sealed: Collection<SealedRecord>;
  sharedItems: Collection<SharedItemRecord>;
  sharedImages: Collection<SharedImageRecord>;
  channels: Collection<ChannelRecord>;
  /** SHARE-009 2: 직접 등록 아바타. id는 사람 id(한 사람 한 장, 덮어쓰기). */
  avatarImages: Collection<SharedImageRecord>;
  profiles: Collection<ProfileRecord>;
  comments: Collection<CommentRecord>;
  likes: Collection<LikeRecord>;
  messages: Collection<MessageRecord>;
  pushSubscriptions: Collection<PushSubscriptionRecord>;
  pushKeys: Collection<VapidKeyRecord>;
  dmKeys: Collection<DmKeyRecord>;
  assets: AssetTable;
  saveImage(id: string, bytes: Uint8Array): Promise<void>;
  readImage(id: string): Promise<Uint8Array | null>;
  listJobs(): JobRecord[];
  getJob(id: string): JobRecord | undefined;
  saveJob(job: JobRecord): void;
  removeJob(id: string): void;
  transaction<T>(fn: () => T): T;
  subscribe(fn: () => void): () => void;
  close(): void;
}

function createSqliteStore(path: string, images: ImageIo): Store {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, data TEXT NOT NULL);
  `);

  const assets = createAssetTable(db, images);

  const q = {
    jobs: db.prepare('SELECT data FROM jobs ORDER BY created_at DESC'),
    job: db.prepare('SELECT data FROM jobs WHERE id = ?'),
    putJob: db.prepare('INSERT OR REPLACE INTO jobs (id, created_at, data) VALUES (?, ?, ?)'),
    delJob: db.prepare('DELETE FROM jobs WHERE id = ?'),
  };
  db.exec(
    'CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, created_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id))',
  );
  const d = {
    list: db.prepare('SELECT data FROM docs WHERE kind = ? ORDER BY created_at DESC'),
    ids: db.prepare('SELECT id FROM docs WHERE kind = ? ORDER BY created_at DESC'),
    get: db.prepare('SELECT data FROM docs WHERE kind = ? AND id = ?'),
    put: db.prepare('INSERT OR REPLACE INTO docs (kind, id, created_at, data) VALUES (?, ?, ?, ?)'),
    del: db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?'),
    keep: db.prepare(
      'DELETE FROM docs WHERE kind = ?1 AND id NOT IN (SELECT id FROM docs WHERE kind = ?1 ORDER BY created_at DESC LIMIT ?2)',
    ),
  };
  const collection = <T extends { id: string; createdAt: number }>(kind: string): Collection<T> => ({
    list: () => d.list.all(kind).map(parse<T>),
    ids: () => d.ids.all(kind).map((row) => (row as { id: string }).id),
    get: (id) => {
      const row = d.get.get(kind, id);
      return row ? parse<T>(row) : undefined;
    },
    save: (doc) => void d.put.run(kind, doc.id, doc.createdAt, JSON.stringify(doc)),
    remove: (id) => void d.del.run(kind, id),
    keep: (count) => void d.keep.run(kind, count),
  });
  const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;
  const listeners = new Set<() => void>();
  let inTx = false;

  return {
    customs: collection<CustomDto>('custom'),
    engines: collection<EngineRecord>('engine'),
    engineSeeds: collection<{ id: string; createdAt: number }>('engine-seed'),
    vault: collection<VaultDoc>('vault'),
    inputUploads: collection<InputUploadRecord>('input-upload'),
    importCursors: collection<ImportCursorRecord>('import-cursor'),
    officialManifests: collection<{ id: string; createdAt: number; hashes: Record<string, string> }>(
      'official-manifest',
    ),
    modelLinks: collection<ModelLinksRecord>('model-links'),
    assist: collection<AssistRecord>('assist'),
    assistLinks: collection<AssistLinkRecord>('assist-link'),
    plan: collection<PlanRecord>('plan'),
    readings: collection<{ id: string; createdAt: number; reading: WorkflowReading }>('reading'),
    shareInvites: collection<InviteRecord>('share-invite'),
    shareMembers: collection<MemberRecord>('share-member'),
    shareAudit: collection<AuditRecord>('share-audit'),
    shareConfig: collection<ShareConfig>('share-config'),
    sharePasskeys: collection<PasskeyRecord>('share-passkey'),
    sealed: collection<SealedRecord>('sealed'),
    sharedItems: collection<SharedItemRecord>('shared-item'),
    sharedImages: collection<SharedImageRecord>('shared-image'),
    channels: collection<ChannelRecord>('channel'),
    avatarImages: collection<SharedImageRecord>('avatar-image'),
    profiles: collection<ProfileRecord>('profile'),
    comments: collection<CommentRecord>('comment'),
    likes: collection<LikeRecord>('like'),
    messages: collection<MessageRecord>('message'),
    pushSubscriptions: collection<PushSubscriptionRecord>('push-sub'),
    pushKeys: collection<VapidKeyRecord>('push-key'),
    dmKeys: collection<DmKeyRecord>('dm_key'),
    assets,
    saveImage: async (id, bytes) => {
      await images.save(id, bytes);
    },
    readImage: images.read,
    listJobs: () => q.jobs.all().map(parse<JobRecord>),
    getJob: (id) => [q.job.get(id)].filter(Boolean).map(parse<JobRecord>)[0],
    removeJob: (id) => void q.delJob.run(id),
    saveJob: (job) => {
      q.putJob.run(job.id, job.createdAt, JSON.stringify(job));
      for (const fn of listeners) fn();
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

export function createMemoryStore(): Store {
  const images = new Map<string, Uint8Array>();
  return createSqliteStore(':memory:', {
    save: async (id, bytes) => void images.set(id, bytes),
    read: async (id) => images.get(id) ?? null,
    remove: async (id) => void images.delete(id),
  });
}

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
  const legacy = join(dir, 'assets.json');
  if (existsSync(legacy)) {
    const now = Date.now();
    for (const raw of JSON.parse(readFileSync(legacy, 'utf8')) as Array<AssetRecord & { hidden?: boolean }>) {
      const { hidden, ...rest } = raw;
      const location: AssetLocation = rest.location ?? (hidden ? 'trash' : 'library');
      void store.assets.put({
        ...rest,
        location,
        ...(location === 'trash' && rest.trashedAt === undefined ? { trashedAt: now } : {}),
      });
    }
    renameSync(legacy, `${legacy}.migrated`);
  }
  return store;
}
