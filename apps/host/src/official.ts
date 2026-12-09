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

type ModelRef = OfficialWorkflowDto['models'][number];

/** 모델 항목: 실제 index는 이름 문자열, 옛 형식·픽스처는 객체. */
function toModel(m: unknown): ModelRef | undefined {
  if (typeof m === 'string') return { name: m };
  if (m && typeof m === 'object' && typeof (m as ModelRef).name === 'string') return m as ModelRef;
  return undefined;
}

/**
 * Adapter: ComfyUI 템플릿 목록 두 모양을 하나로. 실제 엔진은 [분류{templates[]}]이고 내용 해시가 없어
 * 원격 버전을 이름·날짜·크기의 해시로 둔다(템플릿이 바뀌면 날짜·크기가 바뀐다).
 */
function parseTemplateIndex(raw: unknown): TemplateEntry[] {
  if (!Array.isArray(raw)) return [];
  const nested = raw.some((c) => c && typeof c === 'object' && Array.isArray((c as { templates?: unknown }).templates));
  const items: Record<string, unknown>[] = nested
    ? raw.flatMap((c) => ((c as { templates?: unknown[] }).templates ?? []) as Record<string, unknown>[])
    : (raw as Record<string, unknown>[]);
  return items.map((item) => {
    const name = String(item.name ?? '');
    const path = String(item.path ?? (nested ? `${name}.json` : name));
    const hash = item.hash
      ? String(item.hash)
      : createHash('sha256')
          .update(`${name}|${item.date ?? ''}|${item.size ?? ''}`)
          .digest('hex');
    const models = Array.isArray(item.models) ? item.models.map(toModel).filter((m) => m !== undefined) : [];
    return { path, title: String(item.title ?? name ?? path), hash, models };
  });
}

/** 워크플로 안 노드 properties.models(서브그래프 포함)의 받을 모델. 같은 폴더·이름은 한 번만. */
function workflowModels(raw: unknown): ModelRef[] {
  const out = new Map<string, ModelRef>();
  const visit = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
      const models = (n as { properties?: { models?: unknown } })?.properties?.models;
      if (!Array.isArray(models)) continue;
      for (const m of models) {
        const r = toModel(m);
        if (r?.url && r.directory)
          out.set(`${r.directory}/${r.name}`, { name: r.name, url: r.url, directory: r.directory });
      }
    }
  };
  const w = raw as { nodes?: unknown; definitions?: { subgraphs?: Array<{ nodes?: unknown }> } };
  visit(w?.nodes);
  for (const sg of w?.definitions?.subgraphs ?? []) visit(sg.nodes);
  return [...out.values()];
}

/** 실제 ComfyUI 엔진의 /templates/index.json · /templates/<path> 를 읽는 TemplateSource. */
export function createHttpTemplateSource(baseUrl: string, fetchFn: typeof fetch = fetch): TemplateSource {
  const base = baseUrl.replace(/\/+$/, '');
  // 주소 없는 엔진(가짜 엔진·지워진 엔진): 상대 경로로 찌르지 않고 템플릿 없음으로 답한다.
  if (!base)
    return {
      list: async () => [],
      fetch: async (path) => {
        throw new HttpError(404, `no template source: ${path}`, 'request.invalid');
      },
    };
  return {
    async list() {
      const res = await fetchFn(`${base}/templates/index.json`);
      if (!res.ok) throw new HttpError(502, `template index fetch failed: ${res.status}`, 'internal');
      const raw = (await res.json()) as unknown;
      return parseTemplateIndex(raw);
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
      const current = await readCurrent(engine, entry.path);
      const hashC = current?.hash;
      // 받아 둔 워크플로가 있으면 그 안의 받을 주소·폴더가 정본이다(index에는 이름만 있다).
      const inFile = current ? workflowModels(current.raw) : [];
      const models = inFile.length > 0 ? inFile : entry.models;
      out.push({
        path: entry.path,
        title: entry.title,
        state: judgeOfficialState(entry.hash, hashB, hashC),
        models: await Promise.all(
          models.map(async (m) => (m.directory ? { ...m, present: (await filesIn(m.directory)).has(m.name) } : m)),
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
      const hashC = (await readCurrent(engine, path))?.hash;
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
            nextManifest[path] = recordOf(entry.hash, writtenHash);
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
