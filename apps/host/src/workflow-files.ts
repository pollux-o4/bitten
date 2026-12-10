// WF-002: 엔진 userdata `workflows/`의 파일(목록·읽기·옮기기·지우기). 내용의 뜻(변환·실행)은 모른다.
import { basename, dirname, extname } from 'node:path';
import type { CreateWorkflowFolderDto, PatchWorkflowDto, PatchWorkflowFolderDto, WorkflowDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { allOrNothing } from './all-or-nothing.ts';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './jobs.ts';
import type { Store } from './store.ts';

interface Deps {
  engines: EngineSource;
  store: Pick<Store, 'customs'>;
}

const isJson = (path: string) => path.toLowerCase().endsWith('.json');

/** `<engine>:<path>` 형식의 워크플로 id를 분해한다. */
export function parseWorkflowId(engines: EngineSource, id: string): { engine: ComfyPort; path: string } {
  const sep = id.indexOf(':');
  if (sep <= 0) throw notFound(id);
  const engineId = id.slice(0, sep);
  const path = id.slice(sep + 1);
  const engine = engines.get(engineId);
  if (!engine || !path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) {
    throw notFound(id);
  }
  return { engine, path };
}

const notFound = (what: string) => new HttpError(404, `workflow not found: ${what}`, 'workflow.notFound');

export function isExistsError(err: unknown): boolean {
  return err instanceof Error && err.message === 'exists';
}

/** 엔진의 'exists' 오류를 HTTP 409 충돌 오류로 바꾼다. */
export function rethrowIfExists(err: unknown, path: string): void {
  if (isExistsError(err)) {
    throw new HttpError(409, `workflow already exists: ${path}`, 'workflow.exists');
  }
}

export function folderOf(path: string): string {
  const dir = dirname(path);
  return dir === '.' ? '' : dir;
}

export function joinPath(dir: string, file: string): string {
  return dir ? `${dir}/${file}` : file;
}

export async function readRaw(engine: ComfyPort, path: string, id: string): Promise<unknown> {
  try {
    return await engine.readWorkflow(path);
  } catch {
    throw notFound(id);
  }
}

/** 워크플로 id를 해석해 원본 데이터와 수정 시각을 읽는다. */
export async function openWorkflowFile(
  engines: EngineSource,
  id: string,
): Promise<{ engine: ComfyPort; path: string; raw: unknown; modified: number }> {
  const { engine, path } = parseWorkflowId(engines, id);
  const [raw, files] = await Promise.all([readRaw(engine, path, id), engine.workflowFiles().catch(() => [])]);
  const modified = files.find((f) => f.path === path)?.modified ?? 0;
  return { engine, path, raw, modified };
}

export async function listWorkflows(deps: Pick<Deps, 'engines'>): Promise<WorkflowDto[]> {
  const perEngine = await Promise.all(
    deps.engines.list().map(async (e) => {
      try {
        const files = await e.workflowFiles();
        return files
          .filter((f) => isJson(f.path))
          .map(
            (f): WorkflowDto => ({
              id: `${e.id}:${f.path}`,
              name: basename(f.path, extname(f.path)),
              engine: e.id,
              path: f.path,
              nodes: 0,
              modified: f.modified,
              notes: [],
            }),
          );
      } catch {
        // 내려간 엔진은 건너뛴다.
        return [];
      }
    }),
  );
  return perEngine.flat();
}

/** 엔진의 파일 경로를 새 경로로 바꾸는 규칙. 대상이 아니면 undefined. */
type Relocation = (path: string, engineId: string) => string | undefined;

/**
 * 엔진을 차례로, 건드리기 직전에 파일 목록을 읽어 넘긴다: 두 엔진이 같은 workflows/를 봐도 앞에서 처리한 파일을 또 건드리지 않는다.
 * 내려간 엔진은 건너뛴다.
 */
async function* scan(engines: readonly ComfyPort[]): AsyncGenerator<{ engine: ComfyPort; paths: string[] }> {
  for (const engine of engines) {
    const files = await engine.workflowFiles().catch(() => undefined);
    if (files) yield { engine, paths: files.map((f) => f.path) };
  }
}

/** 이 엔진에서 실제로 옮길 것. 워크플로끼리 겹치면 하나도 옮기기 전에 409, 백업(.bak)만 겹치면 제자리에 둔다. */
function planMoves(
  paths: readonly string[],
  next: (path: string) => string | undefined,
): { from: string; to: string }[] {
  const taken = new Set(paths);
  const moves: { from: string; to: string }[] = [];
  for (const from of paths) {
    const to = next(from);
    if (to === undefined || to === from) continue;
    if (taken.has(to)) {
      if (isJson(from)) rethrowIfExists(new Error('exists'), to);
      continue;
    }
    taken.add(to);
    moves.push({ from, to });
  }
  return moves;
}

/**
 * 파일 옮기기의 핵심. 이름 바꾸기·폴더 옮기기·새 폴더에 담기·폴더 이름 바꾸기는 모두 규칙(next)만 다르다(Strategy).
 * 전부 옮기거나 하나도 옮기지 않으며, 옮긴 파일을 쓰던 커스텀이 따라간다. O(파일 + 커스텀).
 */
async function relocate(
  deps: Pick<Deps, 'store'>,
  engines: readonly ComfyPort[],
  next: Relocation,
  what: string,
): Promise<void> {
  const scanned = new Set<string>();
  await allOrNothing(async (onUndo) => {
    let found = false;
    for await (const { engine, paths } of scan(engines)) {
      scanned.add(engine.id);
      const nextHere = (p: string) => next(p, engine.id);
      found ||= paths.some((p) => isJson(p) && nextHere(p) !== undefined);
      for (const { from, to } of planMoves(paths, nextHere)) {
        try {
          await engine.moveWorkflow(from, to);
        } catch (err) {
          rethrowIfExists(err, to);
          throw new HttpError(502, `move failed: ${from}`, 'workflow.partial');
        }
        onUndo(() => engine.moveWorkflow(to, from));
      }
    }
    if (!found) throw notFound(what);
  });
  for (const c of deps.store.customs.list()) {
    const sep = c.workflow.indexOf(':');
    const engineId = c.workflow.slice(0, sep);
    const to = scanned.has(engineId) ? next(c.workflow.slice(sep + 1), engineId) : undefined;
    if (to !== undefined) deps.store.customs.save({ ...c, workflow: `${engineId}:${to}` });
  }
}

/** 규칙에 맞는 파일을 지운다. 되돌릴 수 없으므로 중간에 막히면 거기서 멈춘다. */
async function purge(engines: readonly ComfyPort[], match: (path: string) => boolean, what: string): Promise<void> {
  let found = false;
  for await (const { engine, paths } of scan(engines)) {
    for (const path of paths.filter(match)) {
      found = true;
      try {
        await engine.removeWorkflow(path);
      } catch {
        throw new HttpError(502, `delete failed: ${path}`, 'workflow.partial');
      }
    }
  }
  if (!found) throw notFound(what);
}

const inFolder = (path: string, dir: string) => path.startsWith(`${dir}/`);

/** 이름·폴더 바꾸기. 새 id를 돌려준다. */
export async function moveWorkflow(deps: Deps, id: string, dto: PatchWorkflowDto): Promise<string> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const dir = (dto.folder ?? folderOf(path)).replace(/\/+$/, '');
  const name = dto.name ?? basename(path, extname(path));
  const to = joinPath(dir, name.endsWith('.json') ? name : `${name}.json`);
  await relocate(deps, [engine], (p) => (p === path ? to : undefined), id);
  return `${engine.id}:${to}`;
}

export async function removeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<void> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  await purge([engine], (p) => p === path, id);
}

/** 새 폴더: 고른 워크플로를 그 폴더로 모은다(엔진은 빈 폴더를 저장하지 않는다). */
export async function createWorkflowFolder(deps: Deps, dto: CreateWorkflowFolderDto): Promise<void> {
  const picked = new Set(dto.workflows);
  const engines = new Set(dto.workflows.map((id) => parseWorkflowId(deps.engines, id).engine));
  await relocate(
    deps,
    [...engines],
    (p, engineId) => (picked.has(`${engineId}:${p}`) ? joinPath(dto.path, basename(p)) : undefined),
    dto.path,
  );
}

/** 폴더 이름 바꾸기: 하위 폴더·백업 파일까지, 모든 엔진에서. */
export async function renameWorkflowFolder(deps: Deps, { from, to }: PatchWorkflowFolderDto): Promise<void> {
  await relocate(
    deps,
    deps.engines.list(),
    (p) => (inFolder(p, from) ? `${to}${p.slice(from.length)}` : undefined),
    from,
  );
}

/** 폴더 삭제: 하위 폴더까지 목록에 보이는 .json만. 배치 저장이 남긴 .bak은 되살릴 수 있게 둔다. */
export async function removeWorkflowFolder(deps: Pick<Deps, 'engines'>, dir: string): Promise<void> {
  await purge(deps.engines.list(), (p) => isJson(p) && inFolder(p, dir), dir);
}
