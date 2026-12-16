// WF-002
import { createHash } from 'node:crypto';
import type { OfficialModelSize, OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import {
  type ComfyPort,
  indexModelFiles,
  isUsable,
  type ModelFiles,
  type ModelLinks,
  readinessOf,
  readWorkflowFile,
} from '@bitten/domain';
import { allOrNothing } from './all-or-nothing.ts';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './errors.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';

export const OFFICIAL_DIR = 'comfyui_official';

import { assertSafeTemplatePath, type ModelRef, type TemplateSource, workflowModels } from './official-source.ts';

function parseTemplate(path: string, bytes: Uint8Array): unknown {
  try {
    readWorkflowFile(path, bytes);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (err) {
    throw new HttpError(
      400,
      `invalid workflow template ${path}: ${err instanceof Error ? err.message : String(err)}`,
      'request.invalid',
    );
  }
}

export function hashWorkflowData(data: unknown): string {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

/** 매니페스트 기록: 받을 때의 원격 버전(R)과 쓴 내용(C). 옛 기록은 해시 하나(R=C). */
const recordOf = (r: string, c: string) => `${r}|${c}`;
function parseRecord(b: string): { r: string; c: string } {
  const i = b.indexOf('|');
  return i < 0 ? { r: b, c: b } : { r: b.slice(0, i), c: b.slice(i + 1) };
}

function judgeOfficialState(hashR: string, hashB: string | undefined, hashC: string | undefined): OfficialState {
  if (hashC === undefined) return hashB === undefined ? 'new' : 'deleted';
  if (hashB === undefined) return hashC === hashR ? 'current' : 'modified';
  const b = parseRecord(hashB);
  if (hashC !== b.c) return 'modified';
  return hashR === b.r ? 'current' : 'update';
}

function officialCopyPath(path: string): string {
  const dot = path.lastIndexOf('.');
  if (dot <= 0) return `${path} (공식 최신)`;
  return `${path.slice(0, dot)} (공식 최신)${path.slice(dot)}`;
}

function loadManifest(store: Store, engineId: string): Record<string, string> {
  const doc = store.officialManifests.get(engineId);
  return doc ? { ...doc.hashes } : {};
}

async function readCurrent(engine: ComfyPort, relPath: string): Promise<{ raw: unknown; hash: string } | undefined> {
  try {
    const raw = await engine.readWorkflow(`${OFFICIAL_DIR}/${relPath}`);
    return { raw, hash: hashWorkflowData(raw) };
  } catch {
    return undefined;
  }
}

const READ_LIMIT = 8;
// 원격 템플릿은 버전 해시가 같으면 내용도 같다: 엔진·경로·해시로 한 번만 읽는다.
const REMOTE_MEMO_MAX = 4096;
const remoteMemo = new Map<string, Promise<ModelRef[]>>();
function remoteModels(engineId: string, source: TemplateSource, entry: { path: string; hash: string }) {
  const key = `${engineId}|${entry.path}|${entry.hash}`;
  let hit = remoteMemo.get(key);
  if (!hit) {
    // 실패는 기억하지 않는다: 다음 목록 요청에서 다시 읽는다.
    hit = source
      .fetch(entry.path)
      .then((bytes) => workflowModels(JSON.parse(new TextDecoder().decode(bytes))))
      .catch(() => {
        remoteMemo.delete(key);
        return [];
      });
    if (remoteMemo.size >= REMOTE_MEMO_MAX) remoteMemo.delete(remoteMemo.keys().next().value as string);
    remoteMemo.set(key, hit);
  }
  return hit;
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, i: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface OfficialService {
  list(engineId: string): Promise<OfficialWorkflowDto[]>;
  sync(engineId: string, paths: string[]): Promise<OfficialWorkflowDto[]>;
  sizes(engineId: string, path: string): Promise<OfficialModelSize[]>;
}

// 주소마다 한 번만 묻는다(파일 크기는 주소가 같으면 같다). 실패는 기억하지 않는다.
const sizeMemo = new Map<string, Promise<number | undefined>>();
function sizeOnce(source: TemplateSource, url: string) {
  let hit = sizeMemo.get(url);
  if (!hit) {
    hit = (source.sizeOf?.(url) ?? Promise.resolve(undefined)).then((n) => {
      if (n === undefined) sizeMemo.delete(url);
      return n;
    });
    if (sizeMemo.size >= REMOTE_MEMO_MAX) sizeMemo.delete(sizeMemo.keys().next().value as string);
    sizeMemo.set(url, hit);
  }
  return hit;
}

function judgeModel(m: ModelRef, files: ModelFiles, links: ModelLinks): ModelRef {
  const r = readinessOf(m.name, files, links);
  const extra = r.state === 'found' ? { found: r.file } : 'file' in r ? { linked: r.file } : {};
  return { ...m, present: isUsable(r), ...extra };
}

export function createOfficialService(deps: {
  engines: EngineSource;
  store: Store;
  sourceFor: (engineId: string) => TemplateSource;
}): OfficialService {
  function requireEngine(engineId: string): ComfyPort {
    const engine = deps.engines.get(engineId);
    if (!engine) throw new HttpError(404, `engine not found: ${engineId}`, 'request.invalid');
    return engine;
  }

  async function list(engineId: string): Promise<OfficialWorkflowDto[]> {
    const engine = requireEngine(engineId);
    const source = deps.sourceFor(engineId);
    const entries = await source.list();
    const manifest = loadManifest(deps.store, engineId);
    const links = linksOf(deps.store, engineId);
    const out: OfficialWorkflowDto[] = [];
    // 폴더 종류별로 한 번만 묻는다: 템플릿 수와 무관하게 엔진 조회는 O(폴더 종류 수).
    const filesBy = new Map<string, Promise<ModelFiles>>();
    const filesIn = (dir: string) => {
      let f = filesBy.get(dir);
      if (!f) {
        f = engine.modelFiles(dir).then(
          (xs) => indexModelFiles(xs),
          () => indexModelFiles([]),
        );
        filesBy.set(dir, f);
      }
      return f;
    };
    // 받아 둔 파일만 읽는다: 템플릿 수만큼이 아니라 목록 1번 + 받은 파일 수만큼 요청한다.
    for (const entry of entries) assertSafeTemplatePath(entry.path);
    const saved = new Set((await engine.workflowFiles().catch(() => [])).map((f) => f.path));
    const currents = await mapLimit(entries, READ_LIMIT, (e) =>
      saved.has(`${OFFICIAL_DIR}/${e.path}`) ? readCurrent(engine, e.path) : Promise.resolve(undefined),
    );
    // 모델의 정본은 워크플로 파일: 받아 둔 사본, 없으면 그 원격 버전.
    const modelsOf = await mapLimit(entries, READ_LIMIT, (e, i) => {
      const c = currents[i];
      return c ? Promise.resolve(workflowModels(c.raw)) : remoteModels(engineId, source, e);
    });
    for (const [i, entry] of entries.entries()) {
      const hashB = manifest[entry.path];
      const current = currents[i];
      const hashC = current?.hash;
      const models = modelsOf[i] ?? [];
      out.push({
        path: entry.path,
        title: entry.title,
        ...entry.card,
        state: judgeOfficialState(entry.hash, hashB, hashC),
        models: await Promise.all(
          models.map(async (m) => (m.directory ? judgeModel(m, await filesIn(m.directory), links) : m)),
        ),
      });
    }
    return out;
  }

  async function sync(engineId: string, paths: string[]): Promise<OfficialWorkflowDto[]> {
    const engine = requireEngine(engineId);
    const source = deps.sourceFor(engineId);
    for (const p of paths) assertSafeTemplatePath(p);

    const entries = await source.list();
    const byPath = new Map(entries.map((e) => [e.path, e]));
    const manifest = loadManifest(deps.store, engineId);
    const nextManifest = { ...manifest };

    const writes: { target: string; data: unknown; path: string; record: string | undefined }[] = [];
    for (const path of paths) {
      const entry = byPath.get(path);
      if (!entry) throw new HttpError(404, `template not found: ${path}`, 'request.invalid');
      const hashB = manifest[path];
      const hashC = (await readCurrent(engine, path))?.hash;
      const state = judgeOfficialState(entry.hash, hashB, hashC);

      const bytes = await source.fetch(path);
      const parsed = parseTemplate(path, bytes);

      const relTarget = state === 'modified' ? officialCopyPath(path) : path;
      writes.push({
        target: `${OFFICIAL_DIR}/${relTarget}`,
        data: parsed,
        path,
        record: state === 'modified' ? undefined : recordOf(entry.hash, hashWorkflowData(parsed)),
      });
    }

    await allOrNothing(async (onUndo) => {
      for (const w of writes) {
        const previous = await engine.readWorkflow(w.target).catch(() => undefined);
        await engine.writeWorkflow(w.target, w.data, true);
        onUndo(() =>
          previous === undefined ? engine.removeWorkflow(w.target) : engine.writeWorkflow(w.target, previous, true),
        );
        if (w.record) nextManifest[w.path] = w.record;
      }
    });

    deps.store.officialManifests.save({ id: engineId, createdAt: Date.now(), hashes: nextManifest });
    return list(engineId);
  }

  /** 주소는 템플릿 워크플로에 적힌 것만 읽는다(임의 주소를 대신 찌르지 않는다). */
  async function sizes(engineId: string, path: string): Promise<OfficialModelSize[]> {
    const engine = requireEngine(engineId);
    const source = deps.sourceFor(engineId);
    assertSafeTemplatePath(path);
    const entry = (await source.list()).find((e) => e.path === path);
    if (!entry) throw new HttpError(404, `template not found: ${path}`, 'request.invalid');
    const current = await readCurrent(engine, path);
    const models = current ? workflowModels(current.raw) : await remoteModels(engineId, source, entry);
    const out = await Promise.all(
      models.map(async (m) => {
        const size = m.url && m.directory ? await sizeOnce(source, m.url) : undefined;
        return size === undefined || !m.directory ? undefined : { name: m.name, directory: m.directory, size };
      }),
    );
    return out.filter((x): x is OfficialModelSize => x !== undefined);
  }

  return { list, sync, sizes };
}
