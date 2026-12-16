// WF-002
import { basename, dirname, extname } from 'node:path';
import type { CreateWorkflowFolderDto, PatchWorkflowDto, PatchWorkflowFolderDto, WorkflowDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { allOrNothing } from './all-or-nothing.ts';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './errors.ts';
import type { Store } from './store.ts';
import { splitWorkflowId } from './workflow-id.ts';

interface Deps {
  engines: EngineSource;
  store: Pick<Store, 'customs'>;
}

const isJson = (path: string) => path.toLowerCase().endsWith('.json');

export function parseWorkflowId(engines: EngineSource, id: string): { engine: ComfyPort; path: string } {
  const parts = splitWorkflowId(id);
  const engine = parts && engines.get(parts.engineId);
  if (!engine) throw notFound(id);
  return { engine, path: parts.path };
}

const notFound = (what: string) => new HttpError(404, `workflow not found: ${what}`, 'workflow.notFound');

export function isExistsError(err: unknown): boolean {
  return err instanceof Error && err.message === 'exists';
}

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
        return [];
      }
    }),
  );
  return perEngine.flat();
}

type Relocation = (path: string, engineId: string) => string | undefined;

/** 두 엔진이 같은 workflows/를 봐도 중복 처리하지 않도록 건드리기 직전에 목록을 읽는다. */
async function* scan(engines: readonly ComfyPort[]): AsyncGenerator<{ engine: ComfyPort; paths: string[] }> {
  for (const engine of engines) {
    const files = await engine.workflowFiles().catch(() => undefined);
    if (files) yield { engine, paths: files.map((f) => f.path) };
  }
}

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

export async function renameWorkflowFolder(deps: Deps, { from, to }: PatchWorkflowFolderDto): Promise<void> {
  await relocate(
    deps,
    deps.engines.list(),
    (p) => (inFolder(p, from) ? `${to}${p.slice(from.length)}` : undefined),
    from,
  );
}

/** .json만 지우고 .bak은 복구용으로 둔다. */
export async function removeWorkflowFolder(deps: Pick<Deps, 'engines'>, dir: string): Promise<void> {
  await purge(deps.engines.list(), (p) => isJson(p) && inFolder(p, dir), dir);
}
