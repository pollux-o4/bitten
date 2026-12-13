// CUS-001 · WF-002: 워크플로·커스텀 실행과 커스텀 저장.
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  type CreateCustomDto,
  type CustomDto,
  ImageInput,
  type JobDto,
  type PatchCustomDto,
  type RunDto,
} from '@bitten/contracts';
import {
  type ApiGraph,
  applyValues,
  type ComfyPort,
  inputAt,
  nearestAspect,
  optionsOf,
  type ProFeature,
  relinkGraph,
  type WorkflowOption,
} from '@bitten/domain';
import * as v from 'valibot';
import type { EngineSource } from './engine-registry.ts';
import { HttpError, messageOf } from './errors.ts';
import { createInputUploader } from './input-upload.ts';
import { candidates, enqueue } from './jobs/dispatch.ts';
import { loadInput } from './jobs/input.ts';
import { linksOf } from './model-links.ts';
import type { Store } from './store.ts';
import { parseWorkflowId, readRaw } from './workflow-files.ts';
import { readWith } from './workflow-reading.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  now: () => number;
  random: () => number;
}

interface Loaded {
  prompt: ApiGraph;
  /** bitten에서 고칠 수 있는 칸. */
  options: readonly WorkflowOption[];
  /** 입력 칸이 사라져 쓸 곳이 없는 값은 뺐다. */
  values: Record<string, unknown>;
}

function apply(graph: ApiGraph, values: Record<string, unknown>): ApiGraph {
  try {
    return applyValues(graph, values);
  } catch (err) {
    throw new HttpError(400, messageOf(err), 'request.invalid');
  }
}

const unreadable = (reason = 'unknown') => new HttpError(422, reason, 'workflow.unreadable', { reason });

/** 실행 형식(WF-002). 실행·커스텀이 같은 길로 지나 모델 연결이 빠지지 않는다. */
async function loadPrompt(
  store: Pick<Store, 'modelLinks'>,
  engine: ComfyPort,
  path: string,
  id: string,
  values: Record<string, unknown> = {},
): Promise<Loaded> {
  const raw = await readRaw(engine, path, id);
  const { reading, dropped } = await readWith(engine, raw, values).catch((err: unknown) => {
    throw unreadable(messageOf(err));
  });
  if (!reading.prompt) throw unreadable(reading.blocked);
  const prompt = relinkGraph(reading.prompt, linksOf(store, engine.id), reading.choices);
  return {
    prompt,
    options: optionsOf(prompt, { combos: reading.choices, except: reading.special }),
    values: Object.fromEntries(Object.entries(values).filter(([k]) => !dropped(k))),
  };
}

/** 키가 그래프 옵션인지 확인한다(CUS-001: 없는 키는 저장 전에 막는다). */
function checkKeys({ options }: Loaded, keys: readonly string[]): void {
  const known = new Set(options.map((o) => o.key));
  const bad = keys.filter((k) => !known.has(k));
  if (bad.length) throw new HttpError(400, `unknown option: ${bad.join(', ')}`, 'request.invalid');
}

export async function createCustom(deps: Deps, dto: CreateCustomDto): Promise<CustomDto> {
  const { engine, path } = parseWorkflowId(deps.engines, dto.workflow);
  const loaded = await loadPrompt(deps.store, engine, path, dto.workflow);
  const exposed = dto.exposed ?? [];
  checkKeys(loaded, exposed);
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
  if (!c) throw new HttpError(404, `custom not found: ${id}`, 'workflow.notFound');
  return c;
}

export async function patchCustom(
  deps: Pick<Deps, 'engines' | 'store'>,
  id: string,
  dto: PatchCustomDto,
): Promise<CustomDto> {
  const c = getCustom(deps.store, id);
  const { engine, path } = parseWorkflowId(deps.engines, c.workflow);
  const loaded = await loadPrompt(deps.store, engine, path, c.workflow, { ...c.values, ...dto.values });
  if (dto.exposed) checkKeys(loaded, dto.exposed);
  if (dto.values)
    checkKeys(
      loaded,
      Object.keys(dto.values).filter((k) => k in loaded.values),
    );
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

/** LIC-002 3: 두 번째 이후 엔진(등록 순서, HOST-002)에서 실행하는 순간이 `multiEngine` 사용이다. 첫 엔진은 늘 무료. */
export type RequirePro = (feature: ProFeature) => void;
const requireEngine = (deps: Deps, engine: ComfyPort, require: RequirePro) => {
  if (deps.engines.list()[0]?.id !== engine.id) require('multiEngine');
};

export async function runWorkflow(
  deps: Deps,
  id: string,
  dto: RunDto,
  require: RequirePro = () => {},
): Promise<JobDto[]> {
  const { engine, path } = parseWorkflowId(deps.engines, id);
  requireEngine(deps, engine, require);
  const loaded = await loadPrompt(deps.store, engine, path, id, dto.values);
  const label = basename(path, extname(path));
  return run(deps, engine, loaded, dto, { workflow: id, label });
}

export async function runCustom(
  deps: Deps,
  id: string,
  dto: RunDto,
  require: RequirePro = () => {},
): Promise<JobDto[]> {
  const c = getCustom(deps.store, id);
  const { engine, path } = parseWorkflowId(deps.engines, c.workflow);
  requireEngine(deps, engine, require);
  const values = dto.values ?? {};
  const hidden = Object.keys(values).filter((k) => !c.exposed.includes(k));
  if (hidden.length) throw new HttpError(400, `not exposed: ${hidden.join(', ')}`, 'request.invalid');
  const loaded = await loadPrompt(deps.store, engine, path, c.workflow, { ...c.values, ...values });
  return run(deps, engine, loaded, dto, {
    workflow: c.workflow,
    custom: c.id,
    label: c.name,
  });
}

/** 실행: 워크플로가 놓인 엔진에서만 돌린다. 이미지 값은 그 엔진에 올리고, 시드는 장마다 새로 뽑는다. */
async function run(
  deps: Deps,
  engine: ComfyPort,
  { prompt, options, values }: Loaded,
  dto: RunDto,
  origin: { workflow: string; custom?: string; label: string },
): Promise<JobDto[]> {
  const kinds = new Map(options.map((o) => [o.key, o.kind]));
  const plain: Record<string, unknown> = {};
  const images = new Map<string, Awaited<ReturnType<typeof loadInput>>>();
  for (const [key, value] of Object.entries(values)) {
    if (kinds.get(key) === 'image' && typeof value === 'object') {
      const input = v.safeParse(ImageInput, value);
      if (!input.success)
        throw new HttpError(400, `${key}: image input must be {asset} or {upload}`, 'request.invalid');
      images.set(key, await loadInput(deps.store, input.output, deps.engines.list()));
    } else plain[key] = value;
  }
  const base = apply(prompt, plain);
  const seeds = options.filter((o) => o.role === 'seed' && !(o.key in values)).map((o) => o.key);
  const first = images.values().next().value;
  const size = sizeOf(base, first);
  const ensureInput = createInputUploader(engine, deps.store);
  return enqueue(deps, {
    pool: await candidates([engine], engine.id),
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

/** 프롬프트로 보일 글: 옵션 순서대로 비어 있지 않은 첫 주 프롬프트. */
function promptOf(g: ApiGraph, options: readonly WorkflowOption[]): string | undefined {
  for (const o of options) {
    if (o.role !== 'prompt') continue;
    const value = String(inputAt(g, o.key) ?? '').trim();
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
