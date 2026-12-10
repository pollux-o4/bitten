// WF-002 · goal-onboarding/m5: 엔진 공식 템플릿을 workflows/comfyui_official/로 동기화.
import { createHash } from 'node:crypto';
import type { OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import {
  type ComfyPort,
  indexModelFiles,
  isSafeRelativePath,
  isUsable,
  type ModelFiles,
  type ModelLinks,
  readinessOf,
  readWorkflowFile,
} from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './jobs.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';

export const OFFICIAL_DIR = 'comfyui_official';

export interface TemplateEntry {
  path: string;
  title: string;
  hash: string;
  models: OfficialWorkflowDto['models'];
  card?: TemplateCard;
}

/** 목록 카드에 그릴 정보(index에서 그대로 옮긴다). */
type TemplateCard = Pick<
  OfficialWorkflowDto,
  'thumb' | 'group' | 'kind' | 'description' | 'api' | 'usage' | 'ko' | 'tags' | 'families' | 'date' | 'size'
>;

/** 썸네일로 내어 줄 수 있는 파일 종류. 다른 파일은 이 경로로 새지 않는다. */
const THUMB_TYPES: Readonly<Record<string, string>> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};
export const thumbType = (file: string) => THUMB_TYPES[file.split('.').pop()?.toLowerCase() ?? ''];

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
function parseTemplateIndex(raw: unknown, ko?: unknown): TemplateEntry[] {
  const kos = koIndex(ko);
  if (!Array.isArray(raw)) return [];
  const nested = raw.some((c) => c && typeof c === 'object' && Array.isArray((c as { templates?: unknown }).templates));
  type Section = { title?: unknown; type?: unknown; templates?: unknown[] };
  const items: { item: Record<string, unknown>; section?: Section }[] = nested
    ? (raw as Section[]).flatMap((c) =>
        ((c.templates ?? []) as Record<string, unknown>[]).map((item) => ({ item, section: c })),
      )
    : (raw as Record<string, unknown>[]).map((item) => ({ item }));
  return items.map(({ item, section }) => {
    const name = String(item.name ?? '');
    const path = String(item.path ?? (nested ? `${name}.json` : name));
    const hash = item.hash
      ? String(item.hash)
      : createHash('sha256')
          .update(`${name}|${item.date ?? ''}|${item.size ?? ''}`)
          .digest('hex');
    const models = Array.isArray(item.models) ? item.models.map(toModel).filter((m) => m !== undefined) : [];
    return {
      path,
      title: String(item.title ?? name ?? path),
      hash,
      models,
      card: withKo(cardOf(item, name, section), kos.get(name)),
    };
  });
}

const str = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => !!str(s)) : []);

/** index 항목의 카드 정보. 썸네일은 ComfyUI 관례대로 '<name>-1.<mediaSubtype>'. */
function cardOf(
  item: Record<string, unknown>,
  name: string,
  section?: { title?: unknown; type?: unknown },
): TemplateCard {
  const sub = str(item.mediaSubtype);
  const card: TemplateCard = {};
  const thumb = name && sub ? `${name}-1.${sub}` : undefined;
  if (thumb && thumbType(thumb)) card.thumb = thumb;
  const group = str(section?.title);
  if (group) card.group = group;
  const kind = str(section?.type) ?? str(item.mediaType);
  if (kind) card.kind = kind;
  const description = str(item.description);
  if (description) card.description = description;
  if (item.openSource === false) card.api = true;
  if (typeof item.usage === 'number') card.usage = item.usage;
  const tags = strs(item.tags);
  if (tags.length) card.tags = tags;
  // index의 models는 이름 문자열일 때만 계열 이름이다(객체는 받을 파일).
  const families = strs(item.models);
  if (families.length) card.families = families;
  const date = str(item.date);
  if (date) card.date = date;
  // 0은 '모델 없음(유료 API)'이라 크기로 치지 않는다.
  if (typeof item.size === 'number' && item.size > 0) card.size = item.size;
  return card;
}

type Ko = NonNullable<OfficialWorkflowDto['ko']>;

/** index.ko.json(원문과 같은 모양)을 이름 → 번역 표로. 모양이 다르면 빈 표. O(n). */
function koIndex(raw: unknown): Map<string, Ko> {
  const out = new Map<string, Ko>();
  if (!Array.isArray(raw)) return out;
  for (const c of raw as { title?: unknown; templates?: unknown }[]) {
    if (!Array.isArray(c?.templates)) continue;
    for (const t of c.templates as Record<string, unknown>[]) {
      const name = str(t.name);
      if (!name) continue;
      const ko: Ko = {};
      const title = str(t.title);
      if (title) ko.title = title;
      const description = str(t.description);
      if (description) ko.description = description;
      const group = str(c.title);
      if (group) ko.group = group;
      out.set(name, ko);
    }
  }
  return out;
}
const withKo = (card: TemplateCard, ko?: Ko): TemplateCard => (ko && Object.keys(ko).length ? { ...card, ko } : card);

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
      // 번역은 덤: 없거나 실패해도 원문 목록은 그대로 낸다.
      const ko = await fetchFn(`${base}/templates/index.ko.json`)
        .then((r) => (r.ok ? (r.json() as Promise<unknown>) : undefined))
        .catch(() => undefined);
      return parseTemplateIndex(raw, ko);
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

/** 준비 여부(domain readinessOf): 하위 폴더에서 찾은 파일은 found, 사용자가 고른 연결은 linked로 싣는다. */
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
