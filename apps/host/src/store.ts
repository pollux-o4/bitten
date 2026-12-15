// JOB-003: 저장소. 작업·에셋은 SQLite(node:sqlite), 이미지는 파일. 테스트는 같은 구현을 :memory:로 쓴다.
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AssetLocation, CustomDto, JobDto, SealKeyDto } from '@bitten/contracts';
import type { WorkflowReading } from '@bitten/domain';
import { type AssetRecord, type AssetTable, createAssetTable, type ImageIo } from './asset-table.ts';
import type {
  AuditRecord,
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

export { sha256Hex } from './asset-table.ts';

export type { AssetRecord };

export interface JobRecord extends JobDto {
  promptId: string;
  seed: number;
  /** ETA 기준점(처음 관측한 단계와 시각). */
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

interface ImportCursorRecord {
  id: string;
  createdAt: number;
  cursor: string;
}

/** id로 찾고 만든 순으로 나열하는 문서 묶음(커스텀). */
interface Collection<T extends { id: string; createdAt: number }> {
  list(): T[];
  /** 최근 것부터 id만(내용을 풀지 않는다). */
  ids(): string[];
  get(id: string): T | undefined;
  save(doc: T): void;
  remove(id: string): void;
  /** 최근 count개만 남긴다. */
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

/** ASSIST-003: 켜짐 + 쓰는 연결. url·key·model은 옛 한 벌 설정(처음 읽을 때 연결로 옮긴다). */
export interface AssistRecord {
  id: string;
  createdAt: number;
  enabled: boolean;
  activeId?: string;
  url?: string;
  key?: string;
  model?: string;
}

/** ASSIST-003: 저장한 LLM 연결 하나. */
export interface AssistLinkRecord {
  id: string;
  createdAt: number;
  name: string;
  url: string;
  key?: string;
  model?: string;
}

/** LIC-001·REP-001(id = 'default'). firstImageAt은 한 번 정하면 바꾸지 않는다(이미지를 지워도 체험이 다시 시작되지 않음). */
export interface PlanRecord {
  id: string;
  createdAt: number;
  license?: string;
  firstImageAt?: number;
  /** LIC-001 9: 이 기기가 본 가장 늦은 시각(시계 되돌림 방지). */
  seenAt?: number;
  reportConsent: 'unasked' | 'granted' | 'denied';
}

export interface Store {
  customs: Collection<CustomDto>;
  engines: Collection<EngineRecord>;
  /** HOST-001: BITTEN_ENGINES에서 이미 넣은 엔진 id(지워도 다시 넣지 않는다). */
  engineSeeds: Collection<{ id: string; createdAt: number }>;
  vault: Collection<VaultDoc>;
  inputUploads: Collection<InputUploadRecord>;
  importCursors: Collection<ImportCursorRecord>;
  officialManifests: Collection<{ id: string; createdAt: number; hashes: Record<string, string> }>;
  /** WF-002: 엔진별 모델 연결(원본 이름 → 내 파일). id = 엔진 id. */
  modelLinks: Collection<ModelLinksRecord>;
  /** ASSIST-001·003: AI 도우미 설정(id = 'default'). */
  assist: Collection<AssistRecord>;
  /** ASSIST-003: AI 도우미 연결 목록. */
  assistLinks: Collection<AssistLinkRecord>;
  plan: Collection<PlanRecord>;
  /** ADR-0009: 워크플로 읽기 결과. 언제든 다시 만들 수 있다. */
  readings: Collection<{ id: string; createdAt: number; reading: WorkflowReading }>;
  /** SHARE-001: 초대(해시)·참여자·감사 기록·설정. */
  shareInvites: Collection<InviteRecord>;
  shareMembers: Collection<MemberRecord>;
  shareAudit: Collection<AuditRecord>;
  shareConfig: Collection<ShareConfig>;
  sharePasskeys: Collection<PasskeyRecord>;
  /** SHARE-008 참여자 봉인본 · SHARE-006 공용 갤러리 메타·그림(목록은 메타만 읽는다). */
  sealed: Collection<SealedRecord>;
  sharedItems: Collection<SharedItemRecord>;
  sharedImages: Collection<SharedImageRecord>;
  profiles: Collection<ProfileRecord>;
  comments: Collection<CommentRecord>;
  likes: Collection<LikeRecord>;
  messages: Collection<MessageRecord>;
  dmKeys: Collection<DmKeyRecord>;
  assets: AssetTable;
  saveImage(id: string, bytes: Uint8Array): Promise<void>;
  readImage(id: string): Promise<Uint8Array | null>;
  listJobs(): JobRecord[];
  getJob(id: string): JobRecord | undefined;
  saveJob(job: JobRecord): void;
  removeJob(id: string): void;
  transaction<T>(fn: () => T): T;
  /** 작업이 바뀔 때마다 부른다(SSE, JOB-002). 해제 함수를 돌려준다. */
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
    profiles: collection<ProfileRecord>('profile'),
    comments: collection<CommentRecord>('comment'),
    likes: collection<LikeRecord>('like'),
    messages: collection<MessageRecord>('message'),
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
