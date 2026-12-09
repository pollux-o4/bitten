// WF-002 · goal-onboarding/m5: 엔진 공식 템플릿을 workflows/comfyui_official/로 동기화.
import { createHash } from 'node:crypto';
import type { OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import { type ComfyPort, isSafeRelativePath, readWorkflowFile } from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './jobs.ts';
import type { Store } from './store.ts';

export const OFFICIAL_DIR = 'comfyui_official';

export interface TemplateEntry {
  path: string;
  title: string;
  hash: string;
  models: OfficialWorkflowDto['models'];
}

export interface TemplateSource {
  list(): Promise<TemplateEntry[]>;
  fetch(path: string): Promise<Uint8Array>;
}

/** 실제 ComfyUI 엔진의 /templates/index.json · /templates/<path> 를 읽는 TemplateSource. */
export function createHttpTemplateSource(baseUrl: string, fetchFn: typeof fetch = fetch): TemplateSource {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    async list() {
      const res = await fetchFn(`${base}/templates/index.json`);
      if (!res.ok) throw new HttpError(502, `template index fetch failed: ${res.status}`, 'internal');
      const raw = (await res.json()) as unknown;
      if (!Array.isArray(raw)) return [];
      return raw.map((item: Record<string, unknown>) => ({
        path: String(item.path ?? item.name ?? ''),
        title: String(item.title ?? item.name ?? item.path ?? ''),
        hash: String(item.hash ?? ''),
        models: Array.isArray(item.models) ? (item.models as OfficialWorkflowDto['models']) : [],
      }));
    },
    async fetch(path: string) {
      assertSafeTemplatePath(path);
      const res = await fetchFn(`${base}/templates/${path}`);
      if (!res.ok) throw new HttpError(502, `template fetch failed: ${path} (${res.status})`, 'internal');
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

function assertSafeTemplatePath(path: string): void {
  if (!isSafeRelativePath(path)) {
    throw new HttpError(400, `invalid template path: ${path}`, 'workflow.pathInvalid');
  }
}

export function hashWorkflowData(data: unknown): string {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function judgeOfficialState(hashR: string, hashB: string | undefined, hashC: string | undefined): OfficialState {
  if (hashC === undefined && hashB === undefined) return 'new';
  if (hashC === undefined && hashB !== undefined) return 'deleted';
  if (hashC === hashR) return 'current';
  if (hashC !== hashB) return 'modified';
  return 'update';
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

async function readCurrentHash(engine: ComfyPort, relPath: string): Promise<string | undefined> {
  try {
    const raw = await engine.readWorkflow(`${OFFICIAL_DIR}/${relPath}`);
    return hashWorkflowData(raw);
  } catch {
    return undefined;
  }
}

interface WriteMemento {
  targetPath: string;
  previous: unknown | undefined;
}

interface SyncCommand {
  execute(): Promise<WriteMemento>;
}

export interface OfficialService {
  list(engineId: string): Promise<OfficialWorkflowDto[]>;
  sync(engineId: string, paths: string[]): Promise<OfficialWorkflowDto[]>;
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
    const out: OfficialWorkflowDto[] = [];
    // 폴더 종류별로 한 번만 묻는다: 템플릿 수와 무관하게 엔진 조회는 O(폴더 종류 수).
    const filesBy = new Map<string, Promise<ReadonlySet<string>>>();
    const filesIn = (dir: string) => {
      let f = filesBy.get(dir);
      if (!f) {
        f = engine.modelFiles(dir).then(
          (xs) => new Set(xs),
          () => new Set<string>(),
        );
        filesBy.set(dir, f);
      }
      return f;
    };
    for (const entry of entries) {
      assertSafeTemplatePath(entry.path);
      const hashB = manifest[entry.path];
      const hashC = await readCurrentHash(engine, entry.path);
      out.push({
        path: entry.path,
        title: entry.title,
        state: judgeOfficialState(entry.hash, hashB, hashC),
        models: await Promise.all(
          entry.models.map(async (m) =>
            m.directory ? { ...m, present: (await filesIn(m.directory)).has(m.name) } : m,
          ),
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

    // Command 목록 구성: 검증·경로 결정 후 순차 실행, 실패 시 Memento로 원상 복구.
    const commands: SyncCommand[] = [];
    for (const path of paths) {
      const entry = byPath.get(path);
      if (!entry) throw new HttpError(404, `template not found: ${path}`, 'request.invalid');
      const hashB = manifest[path];
      const hashC = await readCurrentHash(engine, path);
      const state = judgeOfficialState(entry.hash, hashB, hashC);

      const bytes = await source.fetch(path);
      let parsed: unknown;
      try {
        readWorkflowFile(path, bytes);
        parsed = JSON.parse(new TextDecoder().decode(bytes));
      } catch (err) {
        throw new HttpError(
          400,
          `invalid workflow template ${path}: ${err instanceof Error ? err.message : String(err)}`,
          'request.invalid',
        );
      }

      const relTarget = state === 'modified' ? officialCopyPath(path) : path;
      const targetPath = `${OFFICIAL_DIR}/${relTarget}`;
      const writtenHash = hashWorkflowData(parsed);

      commands.push({
        async execute() {
          let previous: unknown | undefined;
          try {
            previous = await engine.readWorkflow(targetPath);
          } catch {
            previous = undefined;
          }
          await engine.writeWorkflow(targetPath, parsed, true);
          if (state !== 'modified') {
            nextManifest[path] = writtenHash;
          }
          return { targetPath, previous };
        },
      });
    }

    const mementos: WriteMemento[] = [];
    try {
      for (const cmd of commands) {
        mementos.push(await cmd.execute());
      }
    } catch (err) {
      for (const m of [...mementos].reverse()) {
        try {
          if (m.previous !== undefined) {
            await engine.writeWorkflow(m.targetPath, m.previous, true);
          } else {
            await engine.removeWorkflow(m.targetPath);
          }
        } catch {
          // 복구 중 오류는 무시하고 원래 오류를 던진다.
        }
      }
      throw err;
    }

    deps.store.officialManifests.save({ id: engineId, createdAt: Date.now(), hashes: nextManifest });
    return list(engineId);
  }

  return { list, sync };
}
