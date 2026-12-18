// JOB-003
import { mkdirSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CustomDto, JobDto, SealKeyDto } from '@bitten/contracts';
import type { WorkflowReading } from '@bitten/domain';
import { type AssetTable, createAssetTable, type ImageIo } from './asset-table.ts';
import { createJobCache } from './job-cache.ts';
import type { LinkInviteRecord, LinkNonceRecord, LinkRecord } from './link-records.ts';
import type { MemberWorkerRecord } from './member-worker.ts';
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
import { type Collection, createDocCollectionFactory } from './store-collection.ts';
import { migrateLegacyAssets } from './store-legacy.ts';

export { type AssetRecord, sha256Hex } from './asset-table.ts';

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
  since?: { step: number; at: number };
  /** SHARE-008: 참여자 실행이면 결과를 이 공개키로 봉인한다(갤러리에 넣지 않음). */
  sealTo?: SealKeyDto;
  startedAt?: number;
  finishedAt?: number;
  peakVramGb?: number;
}

export interface EngineRecord {
  id: string;
  label: string;
  url: string;
  createdAt: number;
  role?: 'main' | 'worker';
  token?: string;
  endsAt?: number;
}

export type EngineSpec = Pick<EngineRecord, 'id' | 'label' | 'url' | 'role' | 'token' | 'endsAt'>;

type ImportCursorRecord = { id: string; createdAt: number; cursor: string };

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
  ownerDevices: Collection<{ id: string; createdAt: number }>;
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
  links: Collection<LinkRecord>;
  linkInvites: Collection<LinkInviteRecord>;
  linkNonces: Collection<LinkNonceRecord>;
  memberWorkers: Collection<MemberWorkerRecord>;
  assets: AssetTable;
  saveImage(id: string, bytes: Uint8Array): Promise<void>;
  readImage(id: string): Promise<Uint8Array | null>;
  listJobs(): JobRecord[];
  listActiveJobs(): JobRecord[];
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
  const collection = createDocCollectionFactory(db);
  const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;
  const listeners = new Set<() => void>();
  let inTx = false;

  const jobs = createJobCache({
    all: () => q.jobs.all().map(parse<JobRecord>),
    one: (id) => [q.job.get(id)].filter(Boolean).map(parse<JobRecord>)[0],
  });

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
    ownerDevices: collection<{ id: string; createdAt: number }>('owner-device'),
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
    links: collection<LinkRecord>('link'),
    linkInvites: collection<LinkInviteRecord>('link-invite'),
    linkNonces: collection<LinkNonceRecord>('link-nonce'),
    memberWorkers: collection<MemberWorkerRecord>('member-worker'),
    assets,
    saveImage: async (id, bytes) => {
      await images.save(id, bytes);
    },
    readImage: images.read,
    listJobs: jobs.list,
    listActiveJobs: jobs.active,
    getJob: jobs.get,
    removeJob: (id) => {
      q.delJob.run(id);
      jobs.removed(id);
    },
    saveJob: (job) => {
      q.putJob.run(job.id, job.createdAt, JSON.stringify(job));
      jobs.saved(job);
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
        jobs.reset();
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
  migrateLegacyAssets(dir, store.assets);
  return store;
}
