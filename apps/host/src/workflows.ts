// WF-002 · CUS-001: 워크플로 보관·실행과 커스텀. 그래프 원본은 그대로 두고 실행 때 값만 덮어쓴다.
import { randomUUID } from 'node:crypto';
import { groupsOf } from '@bitten/comfy';
import {
  type CreateCustomDto,
  type CreateWorkflowDto,
  type CustomDto,
  ImageInput,
  type JobDto,
  type PatchCustomDto,
  type PatchWorkflowDto,
  type RunDto,
  type WorkflowDetailDto,
  type WorkflowDto,
} from '@bitten/contracts';
import {
  type ApiGraph,
  applyValues,
  type ComfyPort,
  checkGraph,
  nearestAspect,
  optionsOf,
  type WorkflowOption,
} from '@bitten/domain';
import * as v from 'valibot';
import { candidates, enqueue, HttpError, loadInput, type Offers } from './jobs.ts';
import type { Store, WorkflowRecord } from './store.ts';

interface Deps {
  engines: ComfyPort[];
  store: Store;
  now: () => number;
  random: () => number;
}

const SEED_INPUTS = new Set(['seed', 'noise_seed']);
const PROMPT_INPUTS = new Set(['text', 'prompt', 'positive']);
// 어떤 그래프든 받아 보고, 못 돌리면 엔진이 거절한다(HOST-002의 다음 엔진으로).
const anyEngine: Offers = async () => ['*'];

export const toWorkflowDto = ({ graph: _g, ...dto }: WorkflowRecord): WorkflowDto => dto;
export const toDetail = (w: WorkflowRecord): WorkflowDetailDto => ({
  ...toWorkflowDto(w),
  groups: groupsOf(w.graph),
  options: optionsOf(w.graph).map((o) => ({ ...o, type: w.graph[o.node]?.class_type ?? '' })),
  graph: w.graph,
});

function getWorkflow(store: Store, id: string): WorkflowRecord {
  const w = store.workflows.get(id);
  if (!w) throw new HttpError(404, `workflow not found: ${id}`);
  return w;
}

function apply(graph: ApiGraph, values: Record<string, unknown>): ApiGraph {
  try {
    return applyValues(graph, values);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : String(err));
  }
}

export function importWorkflow(deps: Deps, dto: CreateWorkflowDto): WorkflowDetailDto {
  const checked = checkGraph(dto.graph);
  if ('error' in checked) throw new HttpError(400, checked.error);
  const rec: WorkflowRecord = {
    id: randomUUID(),
    name: dto.name,
    nodes: Object.keys(checked.graph).length,
    createdAt: deps.now(),
    graph: checked.graph as WorkflowRecord['graph'],
  };
  deps.store.workflows.save(rec);
  return toDetail(rec);
}

export function patchWorkflow(store: Store, id: string, dto: PatchWorkflowDto): WorkflowDetailDto {
  const w = getWorkflow(store, id);
  const next: WorkflowRecord = {
    ...w,
    ...(dto.name ? { name: dto.name } : {}),
    graph: (dto.values ? apply(w.graph, dto.values) : w.graph) as WorkflowRecord['graph'],
  };
  store.workflows.save(next);
  return toDetail(next);
}

export function removeWorkflow(store: Store, id: string): void {
  getWorkflow(store, id);
  store.workflows.remove(id);
}

/** 키가 그래프 옵션인지 확인한다(CUS-001: 없는 키는 저장 전에 막는다). */
function checkKeys(w: WorkflowRecord, keys: readonly string[]): void {
  const known = new Set(optionsOf(w.graph).map((o) => o.key));
  const bad = keys.filter((k) => !known.has(k));
  if (bad.length) throw new HttpError(400, `unknown option: ${bad.join(', ')}`);
}

export function createCustom(deps: Deps, dto: CreateCustomDto): CustomDto {
  const w = getWorkflow(deps.store, dto.workflow);
  const exposed = dto.exposed ?? [];
  checkKeys(w, exposed);
  const c: CustomDto = { id: randomUUID(), name: dto.name, workflow: w.id, exposed, values: {}, createdAt: deps.now() };
  deps.store.customs.save(c);
  return c;
}

function getCustom(store: Store, id: string): CustomDto {
  const c = store.customs.get(id);
  if (!c) throw new HttpError(404, `custom not found: ${id}`);
  return c;
}

export function patchCustom(store: Store, id: string, dto: PatchCustomDto): CustomDto {
  const c = getCustom(store, id);
  const w = getWorkflow(store, c.workflow);
  if (dto.exposed) checkKeys(w, dto.exposed);
  if (dto.values) checkKeys(w, Object.keys(dto.values));
  const next: CustomDto = {
    ...c,
    ...(dto.name ? { name: dto.name } : {}),
    ...(dto.exposed ? { exposed: dto.exposed } : {}),
    ...(dto.values ? { values: { ...c.values, ...dto.values } } : {}),
  };
  store.customs.save(next);
  return next;
}

export function removeCustom(store: Store, id: string): void {
  getCustom(store, id);
  store.customs.remove(id);
}

export function runWorkflow(deps: Deps, id: string, dto: RunDto): Promise<JobDto[]> {
  const w = getWorkflow(deps.store, id);
  return run(deps, w, dto.values ?? {}, dto, { workflow: w.id, label: w.name });
}

export function runCustom(deps: Deps, id: string, dto: RunDto): Promise<JobDto[]> {
  const c = getCustom(deps.store, id);
  const w = getWorkflow(deps.store, c.workflow);
  const values = dto.values ?? {};
  const hidden = Object.keys(values).filter((k) => !c.exposed.includes(k));
  if (hidden.length) throw new HttpError(400, `not exposed: ${hidden.join(', ')}`);
  return run(deps, w, { ...c.values, ...values }, dto, { workflow: w.id, custom: c.id, label: c.name });
}

/** 실행: 이미지 값은 고른 엔진에 올리고, 사용자가 정하지 않은 시드는 장마다 새로 뽑는다. 옵션 목록은 한 번만 만든다. */
async function run(
  deps: Deps,
  w: WorkflowRecord,
  values: Record<string, unknown>,
  dto: RunDto,
  origin: { workflow: string; custom?: string; label: string },
): Promise<JobDto[]> {
  const options = optionsOf(w.graph);
  const kinds = new Map(options.map((o) => [o.key, o.kind]));
  const plain: Record<string, unknown> = {};
  const images = new Map<string, Awaited<ReturnType<typeof loadInput>>>();
  for (const [key, value] of Object.entries(values)) {
    if (kinds.get(key) === 'image' && typeof value === 'object') {
      const input = v.safeParse(ImageInput, value);
      if (!input.success) throw new HttpError(400, `${key}: 이미지 입력은 {asset} 또는 {upload}`);
      images.set(key, await loadInput(deps.store, input.output));
    } else plain[key] = value;
  }
  const base = apply(w.graph, plain);
  const seeds = options.filter((o) => SEED_INPUTS.has(o.input) && !(o.key in values)).map((o) => o.key);
  const first = images.values().next().value;
  const size = sizeOf(base, first);
  return enqueue(deps, {
    pool: await candidates(deps.engines, anyEngine, '*', dto.engine),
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
      for (const [key, img] of images) per[key] = await e.upload(img.bytes, img.name);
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
