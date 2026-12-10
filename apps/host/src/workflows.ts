// WF-002 · CUS-001: 엔진 userdata `workflows/` 기반 워크플로 조회·가져오기·실행과 커스텀.
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname } from 'node:path';
import { groupsOf, type NodeTerm, nodeTerm } from '@bitten/comfy';
import {
  type CreateCustomDto,
  type CustomDto,
  ImageInput,
  type JobDto,
  type PatchCustomDto,
  type PatchWorkflowDto,
  type PatchWorkflowFolderDto,
  type PlacementDto,
  type RunDto,
  type SaveLayoutDto,
  type WorkflowDetailDto,
  type WorkflowDto,
} from '@bitten/contracts';
import {
  type ApiGraph,
  applyPlacement,
  applyValues,
  arrange,
  type ComfyPort,
  layoutOf,
  nearestAspect,
  optionsOf,
  readWorkflowFile,
  relinkGraph,
  type WorkflowLayout,
  type WorkflowOption,
} from '@bitten/domain';
import * as v from 'valibot';
import type { EngineSource } from './engine-registry.ts';
import { createInputUploader } from './input-upload.ts';
import { candidates, enqueue, HttpError, loadInput } from './jobs.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  now: () => number;
  random: () => number;
}

const SEED_INPUTS = new Set(['seed', 'noise_seed']);
const PROMPT_INPUTS = new Set(['text', 'prompt', 'positive']);

/** `<engine>:<path>` 형식의 워크플로 id를 분해한다. */
function parseWorkflowId(engines: EngineSource, id: string): { engine: ComfyPort; path: string } {
  const sep = id.indexOf(':');
  if (sep <= 0) throw new HttpError(404, `workflow not found: ${id}`, 'workflow.notFound');
  const engineId = id.slice(0, sep);
  const path = id.slice(sep + 1);
  const engine = engines.get(engineId);
  if (!engine || !path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) {
    throw new HttpError(404, `workflow not found: ${id}`, 'workflow.notFound');
  }
  return { engine, path };
}

function isExistsError(err: unknown): boolean {
  return err instanceof Error && err.message === 'exists';
}

/** 엔진의 'exists' 오류를 HTTP 409 충돌 오류로 바꾼다. */
function rethrowIfExists(err: unknown, path: string): void {
  if (isExistsError(err)) {
    throw new HttpError(409, `workflow already exists: ${path}`, 'workflow.exists');
  }
}

function apply(graph: ApiGraph, values: Record<string, unknown>): ApiGraph {
  try {
    return applyValues(graph, values);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : String(err));
  }
}

function folderOf(path: string): string {
  const dir = dirname(path);
  return dir === '.' ? '' : dir;
}

function joinPath(dir: string, file: string): string {
  return dir ? `${dir}/${file}` : file;
}

async function readRaw(engine: ComfyPort, path: string, id: string): Promise<unknown> {
  try {
    return await engine.readWorkflow(path);
  } catch {
    throw new HttpError(404, `workflow not found: ${id}`, 'workflow.notFound');
  }
}

/** 워크플로 id를 해석해 원본 데이터와 수정 시각을 읽는다. */
async function openWorkflowFile(
  engines: EngineSource,
  id: string,
): Promise<{ engine: ComfyPort; path: string; raw: unknown; modified: number }> {
  const { engine, path } = parseWorkflowId(engines, id);
  const [raw, files] = await Promise.all([readRaw(engine, path, id), engine.workflowFiles().catch(() => [])]);
  const modified = files.find((f) => f.path === path)?.modified ?? 0;
  return { engine, path, raw, modified };
}

/** 실행 변환 + 모델 연결 치환(WF-002). 실행·커스텀이 같은 길로 지나 연결이 빠지지 않는다. */
async function loadPrompt(
  store: Pick<Store, 'modelLinks'>,
  engine: ComfyPort,
  path: string,
  id: string,
): Promise<{
  prompt: ApiGraph;
  notes: readonly string[];
  raw: unknown;
  choices: Readonly<Record<string, readonly string[]>>;
}> {
  const raw = await readRaw(engine, path, id);
  try {
    const res = await engine.toPrompt(raw);
    return {
      prompt: relinkGraph(res.prompt, linksOf(store, engine.id), res.choices),
      notes: res.notes,
      raw,
      choices: res.choices ?? {},
    };
  } catch (err) {
    throw new HttpError(422, err instanceof Error ? err.message : String(err));
  }
}

export async function listWorkflows(deps: Pick<Deps, 'engines'>): Promise<WorkflowDto[]> {
  const perEngine = await Promise.all(
    deps.engines.list().map(async (e) => {
      try {
        const files = await e.workflowFiles();
        return files
          .filter((f) => f.path.toLowerCase().endsWith('.json'))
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

export async function getWorkflowDetail(
  deps: Pick<Deps, 'engines'> & Partial<Pick<Deps, 'store'>>,
  id: string,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  const [converted, widgets] = await Promise.all([
    engine.toPrompt(raw).then(
      (r) => ({ ok: true as const, ...r }),
      (err: unknown) => ({ ok: false as const, reason: err instanceof Error ? err.message : String(err) }),
    ),
    engine.describe(raw).catch(() => ({})),
  ]);
  const layout = layoutOf(raw, widgets);
  const terms = termsOf(layout);
  const base = {
    id,
    name: basename(path, extname(path)),
    engine: engine.id,
    path,
    modified,
    ...(layout ? { layout } : {}),
    ...(terms ? { terms } : {}),
  };
  // 실행 변환이 막혀도(엔진에 없는 노드 등) 지도는 보여 주고 까닭을 알린다.
  if (!converted.ok)
    return {
      ...base,
      blocked: converted.reason,
      nodes: layout?.nodes.length ?? 0,
      notes: [],
      groups: [],
      options: [],
      graph: {},
    };
  const { notes, choices = {} } = converted;
  const prompt = relinkGraph(converted.prompt, deps.store ? linksOf(deps.store, engine.id) : {}, choices);
  return {
    ...base,
    nodes: Object.keys(prompt).length,
    notes: [...notes],
    groups: groupsOf(prompt),
    options: optionsOf(prompt).map((o) => {
      const list = choices[o.key];
      return { ...o, type: prompt[o.node]?.class_type ?? '', ...(list ? { choices: [...list] } : {}) };
    }),
    graph: prompt as Record<string, unknown>,
  };
}

export async function importWorkflow(
  deps: Pick<Deps, 'engines'>,
  input: { name: string; bytes: Uint8Array; engine?: string },
): Promise<WorkflowDetailDto> {
  const parsed = readWorkflowFile(input.name, input.bytes);
  const data = parsed?.workflow ?? parsed?.prompt;
  if (!data) throw new HttpError(400, 'no workflow');

  let chosen: ComfyPort | undefined;
  if (input.engine) {
    chosen = deps.engines.get(input.engine);
    if (!chosen) throw new HttpError(404, `engine not found: ${input.engine}`);
  } else {
    const statuses = await Promise.all(
      deps.engines
        .list()
        .map(async (e) => ({ engine: e, up: (await e.health().catch(() => undefined))?.state === 'up' })),
    );
    chosen = statuses.find((s) => s.up)?.engine;
    if (!chosen) throw new HttpError(503, 'no engine available');
  }

  const base = basename(input.name, extname(input.name));
  const path = `${base}.json`;
  try {
    await chosen.writeWorkflow(path, data, false);
  } catch (err) {
    rethrowIfExists(err, path);
    throw err;
  }
  return getWorkflowDetail(deps, `${chosen.id}:${path}`);
}

/** 파일이 옮겨지면 그것을 쓰던 커스텀도 새 자리를 가리킨다(그대로 두면 실행이 404). */
function repointCustoms(store: Pick<Store, 'customs'>, next: (workflow: string) => string | undefined): void {
  for (const c of store.customs.list()) {
    const workflow = next(c.workflow);
    if (workflow) store.customs.save({ ...c, workflow });
  }
}

export async function patchWorkflow(
  deps: Pick<Deps, 'engines' | 'store'>,
  id: string,
  dto: PatchWorkflowDto,
): Promise<WorkflowDetailDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const current = folderOf(path);
  const dir = (dto.folder ?? current).replace(/\/+$/, '');
  const name = dto.name ?? basename(path, extname(path));
  const file = name.endsWith('.json') ? name : `${name}.json`;
  const to = joinPath(dir, file);
  if (to !== path) {
    try {
      await engine.moveWorkflow(path, to);
    } catch (err) {
      rethrowIfExists(err, to);
      throw new HttpError(404, `workflow not found: ${id}`, 'workflow.notFound');
    }
    repointCustoms(deps.store, (w) => (w === id ? `${engine.id}:${to}` : undefined));
  }
  return getWorkflowDetail(deps, `${engine.id}:${to}`);
}

/** 같은 폴더에 '<이름> 복사본', 있으면 '<이름> 복사본 2'… 로 원본 파일을 그대로 복제한다. */
export async function duplicateWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<WorkflowDetailDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const raw = await readRaw(engine, path, id);
  const dir = folderOf(path);
  const base = `${basename(path, extname(path))} 복사본`;
  const existing = new Set((await engine.workflowFiles()).map((f) => f.path));
  for (let attempt = 0; attempt < 3; attempt++) {
    let to: string | undefined;
    for (let n = 1; n <= 50; n++) {
      const candidate = joinPath(dir, `${n === 1 ? base : `${base} ${n}`}.json`);
      if (!existing.has(candidate)) {
        to = candidate;
        break;
      }
    }
    if (!to) break;
    try {
      await engine.writeWorkflow(to, raw, false);
      return getWorkflowDetail(deps, `${engine.id}:${to}`);
    } catch (err) {
      if (!isExistsError(err)) throw err;
      existing.add(to);
    }
  }
  throw new HttpError(409, `too many copies: ${path}`);
}

export async function removeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<void> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  try {
    await engine.removeWorkflow(path);
  } catch {
    throw new HttpError(404, `workflow not found: ${id}`, 'workflow.notFound');
  }
}

const isJson = (path: string) => path.toLowerCase().endsWith('.json');

/**
 * 폴더 동작은 목록의 폴더처럼 모든 엔진에 건다. 엔진은 차례로, 바로 전에 파일을 다시 읽어서 처리한다:
 * 두 엔진이 같은 workflows/를 볼 때 앞에서 처리한 파일을 또 건드리지 않는다. 내려간 엔진은 건너뛴다.
 */
async function* folderFiles(engines: EngineSource, dir: string) {
  for (const engine of engines.list()) {
    const all = await engine.workflowFiles().then(
      (files) => files.map((f) => f.path),
      () => [],
    );
    yield { engine, all, inside: all.filter((p) => p.startsWith(`${dir}/`)) };
  }
}

/** 폴더 이름 바꾸기(하위 폴더·백업 파일 포함). 하나라도 막히면 옮긴 것을 되돌린다. */
export async function renameWorkflowFolder(
  deps: Pick<Deps, 'engines' | 'store'>,
  { from, to }: PatchWorkflowFolderDto,
): Promise<void> {
  if (from === to) return;
  const moved: { engine: ComfyPort; path: string; next: string }[] = [];
  let found = false;
  try {
    for await (const { engine, all, inside } of folderFiles(deps.engines, from)) {
      found ||= inside.some(isJson);
      const taken = new Set(all);
      const moves = inside.map((path) => ({ engine, path, next: `${to}${path.slice(from.length)}` }));
      const clash = moves.find((m) => isJson(m.path) && taken.has(m.next));
      if (clash) rethrowIfExists(new Error('exists'), clash.next);
      for (const m of moves) {
        if (taken.has(m.next)) continue; // 백업(.bak)끼리만 겹치면 원래 자리에 둔다.
        try {
          await engine.moveWorkflow(m.path, m.next);
        } catch (err) {
          rethrowIfExists(err, m.next);
          throw new HttpError(502, `folder rename failed: ${m.path}`, 'workflow.partial');
        }
        moved.push(m);
      }
    }
  } catch (err) {
    for (const m of moved.reverse()) await m.engine.moveWorkflow(m.next, m.path).catch(() => undefined);
    throw err;
  }
  if (!found) throw new HttpError(404, `folder not found: ${from}`, 'workflow.notFound');
  repointCustoms(deps.store, (w) => {
    const sep = w.indexOf(':') + 1;
    return w.startsWith(`${from}/`, sep) ? `${w.slice(0, sep)}${to}${w.slice(sep + from.length)}` : undefined;
  });
}

/** 폴더 삭제: 하위 폴더까지 목록에 보이는 .json만 지운다. 배치 저장이 남긴 .bak은 되살릴 수 있게 둔다. */
export async function removeWorkflowFolder(deps: Pick<Deps, 'engines'>, dir: string): Promise<void> {
  let found = false;
  for await (const { engine, inside } of folderFiles(deps.engines, dir)) {
    for (const path of inside.filter(isJson)) {
      found = true;
      try {
        await engine.removeWorkflow(path);
      } catch {
        throw new HttpError(502, `folder delete failed: ${path}`, 'workflow.partial');
      }
    }
  }
  if (!found) throw new HttpError(404, `folder not found: ${dir}`, 'workflow.notFound');
}

/** 키가 그래프 옵션인지 확인한다(CUS-001: 없는 키는 저장 전에 막는다). */
function checkKeys(prompt: ApiGraph, keys: readonly string[]): void {
  const known = new Set(optionsOf(prompt).map((o) => o.key));
  const bad = keys.filter((k) => !known.has(k));
  if (bad.length) throw new HttpError(400, `unknown option: ${bad.join(', ')}`);
}

export async function createCustom(deps: Deps, dto: CreateCustomDto): Promise<CustomDto> {
  const { engine, path } = parseWorkflowId(deps.engines, dto.workflow);
  const { prompt } = await loadPrompt(deps.store, engine, path, dto.workflow);
  const exposed = dto.exposed ?? [];
  checkKeys(prompt, exposed);
  const c: CustomDto = {
    id: randomUUID(),
    name: dto.name,
    workflow: dto.workflow,
    exposed,
    values: {},
    createdAt: deps.now(),
  };
  deps.store.customs.save(c);
  return c;
}

function getCustom(store: Store, id: string): CustomDto {
  const c = store.customs.get(id);
  if (!c) throw new HttpError(404, `custom not found: ${id}`);
  return c;
}

export async function patchCustom(
  deps: Pick<Deps, 'engines' | 'store'>,
  id: string,
  dto: PatchCustomDto,
): Promise<CustomDto> {
  const c = getCustom(deps.store, id);
  const { engine, path } = parseWorkflowId(deps.engines, c.workflow);
  const { prompt } = await loadPrompt(deps.store, engine, path, c.workflow);
  if (dto.exposed) checkKeys(prompt, dto.exposed);
  if (dto.values) checkKeys(prompt, Object.keys(dto.values));
  const next: CustomDto = {
    ...c,
    ...(dto.name ? { name: dto.name } : {}),
    ...(dto.exposed ? { exposed: dto.exposed } : {}),
    ...(dto.values ? { values: { ...c.values, ...dto.values } } : {}),
  };
  deps.store.customs.save(next);
  return next;
}

export function removeCustom(store: Store, id: string): void {
  getCustom(store, id);
  store.customs.remove(id);
}

export async function runWorkflow(deps: Deps, id: string, dto: RunDto): Promise<JobDto[]> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const { prompt } = await loadPrompt(deps.store, engine, path, id);
  const label = basename(path, extname(path));
  return run(deps, engine, prompt, dto.values ?? {}, dto, { workflow: id, label });
}

export async function runCustom(deps: Deps, id: string, dto: RunDto): Promise<JobDto[]> {
  const c = getCustom(deps.store, id);
  const { engine, path } = parseWorkflowId(deps.engines, c.workflow);
  const { prompt } = await loadPrompt(deps.store, engine, path, c.workflow);
  const values = dto.values ?? {};
  const hidden = Object.keys(values).filter((k) => !c.exposed.includes(k));
  if (hidden.length) throw new HttpError(400, `not exposed: ${hidden.join(', ')}`);
  return run(deps, engine, prompt, { ...c.values, ...values }, dto, {
    workflow: c.workflow,
    custom: c.id,
    label: c.name,
  });
}

/** 실행: 워크플로가 놓인 엔진에서만 돌린다. 이미지 값은 그 엔진에 올리고, 시드는 장마다 새로 뽑는다. */
async function run(
  deps: Deps,
  engine: ComfyPort,
  prompt: ApiGraph,
  values: Record<string, unknown>,
  dto: RunDto,
  origin: { workflow: string; custom?: string; label: string },
): Promise<JobDto[]> {
  const options = optionsOf(prompt);
  const kinds = new Map(options.map((o) => [o.key, o.kind]));
  const plain: Record<string, unknown> = {};
  const images = new Map<string, Awaited<ReturnType<typeof loadInput>>>();
  for (const [key, value] of Object.entries(values)) {
    if (kinds.get(key) === 'image' && typeof value === 'object') {
      const input = v.safeParse(ImageInput, value);
      if (!input.success) throw new HttpError(400, `${key}: 이미지 입력은 {asset} 또는 {upload}`);
      images.set(key, await loadInput(deps.store, input.output, deps.engines.list()));
    } else plain[key] = value;
  }
  const base = apply(prompt, plain);
  const seeds = options.filter((o) => SEED_INPUTS.has(o.input) && !(o.key in values)).map((o) => o.key);
  const first = images.values().next().value;
  const size = sizeOf(base, first);
  const ensureInput = createInputUploader(engine, deps.store);
  return enqueue(deps, {
    pool: await candidates([engine], async () => ['*'], '*', engine.id),
    count: dto.count ?? 1,
    fields: {
      prompt: promptOf(base, options) || origin.label,
      model: origin.label,
      aspect: nearestAspect(size.width, size.height),
      ...size,
      workflow: origin.workflow,
      ...(origin.custom ? { custom: origin.custom } : {}),
      ...(first ? { sourceId: first.id } : {}),
    },
    submit: async (e, seed) => {
      const per: Record<string, unknown> = Object.fromEntries(seeds.map((k) => [k, seed]));
      for (const [key, img] of images) {
        per[key] = img.engineInput ?? (await ensureInput(img.bytes, img.name));
      }
      return e.submitGraph(apply(base, per));
    },
  });
}

/** 프롬프트로 보일 글: 옵션 키 순서대로 첫 프롬프트 입력의 실행 값. */
function promptOf(g: ApiGraph, options: readonly WorkflowOption[]): string | undefined {
  for (const o of options) {
    if (o.kind !== 'text' || !PROMPT_INPUTS.has(o.input)) continue;
    const value = String(g[o.node]?.inputs[o.input] ?? '').trim();
    if (value) return value;
  }
  return undefined;
}

/** 결과 크기 추정: 그래프의 width·height, 없으면 첫 입력 이미지, 없으면 1MP 정사각. 실제 결과 파일이 원본이다. */
function sizeOf(g: ApiGraph, img?: { width: number; height: number }): { width: number; height: number } {
  for (const n of Object.values(g)) {
    const { width, height } = n.inputs;
    if (typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0) return { width, height };
  }
  return img ? { width: img.width, height: img.height } : { width: 1024, height: 1024 };
}

/** WF-003 자동 정리 제안(파일은 그대로). UI 형식이 아니면 400. */
export async function arrangeWorkflow(deps: Pick<Deps, 'engines'>, id: string): Promise<PlacementDto> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  const layout = layoutOf(await readRaw(engine, path, id));
  if (!layout) throw new HttpError(400, 'not a ComfyUI editor workflow');
  return arrange(layout);
}

/**
 * WF-003 배치 저장: 노드 위치·묶음 상자만 바꿔 원본 파일에 쓴다. 쓰기 전 원본을 `<경로>.bak`에 남긴다(목록에는 .json만 보인다).
 * 연 뒤 파일이 바뀌었으면(ComfyUI에서 저장) 409로 멈춘다.
 */
export async function saveWorkflowLayout(
  deps: Pick<Deps, 'engines'>,
  id: string,
  dto: SaveLayoutDto,
): Promise<WorkflowDetailDto> {
  const { engine, path, raw, modified } = await openWorkflowFile(deps.engines, id);
  if (modified !== dto.modified) throw new HttpError(409, 'workflow changed since it was opened');
  await engine.writeWorkflow(`${path}.bak`, raw, true);
  await engine.writeWorkflow(path, applyPlacement(raw, dto.placement), true);
  return getWorkflowDetail(deps, id);
}

/** 지도(서브그래프 안쪽 포함)에 나오는 노드 type의 용어집 항목. 하나도 없으면 undefined. */
function termsOf(layout: WorkflowLayout | undefined): Record<string, NodeTerm> | undefined {
  if (!layout) return undefined;
  const out: Record<string, NodeTerm> = {};
  for (const n of [layout.nodes, ...Object.values(layout.subgraphs ?? {}).map((x) => x.nodes)].flat()) {
    const t = nodeTerm(n.type);
    if (t) out[n.type] = t;
  }
  return Object.keys(out).length ? out : undefined;
}
