// CUS-001 · WF-002 · SHARE-008: 워크플로·커스텀·참여자 실행과 커스텀 저장.
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  type CreateCustomDto,
  type CustomDto,
  ImageInput,
  type JobDto,
  type MemberRunDto,
  type PatchCustomDto,
  type RunDto,
  type SealKeyDto,
  type WorkflowOptionDto,
} from '@bitten/contracts';
import {
  type ApiGraph,
  applyValues,
  type ComfyPort,
  inputAt,
  mainPromptKeys,
  memberEditable,
  nearestAspect,
  optionsOf,
  type ProFeature,
  relinkGraph,
  type WorkflowOption,
  withoutDiskOutputs,
} from '@bitten/domain';
import * as v from 'valibot';
import type { EngineSource } from './engine-registry.ts';
import { HttpError, messageOf } from './errors.ts';
import { createInputUploader } from './input-upload.ts';
import { candidates, enqueue } from './jobs/dispatch.ts';
import { loadInput } from './jobs/input.ts';
import { linksOf } from './model-links.ts';
import { saveSealed } from './seal.ts';
import type { Store } from './store.ts';
import { parseWorkflowId, readRaw } from './workflow-files.ts';
import { readWith } from './workflow-reading.ts';
import { getWorkflowDetail } from './workflows.ts';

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
  // CUS-001: 홈은 고른 칸만 그린다. 처음 올릴 때는 주 프롬프트 한 칸을 골라 둔다(최소 입력으로 바로 만들기).
  const exposed = dto.exposed ?? mainPromptKeys((await getWorkflowDetail(deps, dto.workflow, {})).options);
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

/** 실행 경로(워크플로·커스텀·참여자)마다 다른 부분. 순서는 execute 하나가 정한다(Template Method). */
interface RunPlan {
  workflow: string;
  values: Record<string, unknown>;
  /** 없으면 워크플로 파일 이름. */
  label?: string;
  custom?: string;
  count?: number | undefined;
  /** SHARE-008: 고른 엔진. 워크플로는 원래 엔진에서 읽고 이 엔진에서 돌린다. */
  runOn?: ComfyPort;
  /** SHARE-008: 참여자 실행. 디스크 없는 출력으로 바꾸고 결과·설정을 이 키로 봉인한다. */
  sealTo?: SealKeyDto;
}

const STREAMED_OUTPUT = 'SaveImageWebsocket';

async function execute(deps: Deps, plan: RunPlan, require: RequirePro): Promise<JobDto[]> {
  const { engine: source, path } = parseWorkflowId(deps.engines, plan.workflow);
  const engine = plan.runOn ?? source;
  if (deps.engines.list()[0]?.id !== engine.id) require('multiEngine');
  // SHARE-008 1: 디스크로 대신 쓰지 않는다.
  if (plan.sealTo && !(await engine.hasNode?.(STREAMED_OUTPUT).catch(() => false)))
    throw new HttpError(503, `engine lacks ${STREAMED_OUTPUT}`, 'engine.unreachable');
  // 워크플로 정본은 그 파일이 놓인 엔진(source)에서 읽고, 실행만 고른 엔진에서 한다.
  const loaded = await loadPrompt(deps.store, source, path, plan.workflow, plan.values);
  return run(deps, engine, loaded, { ...plan, label: plan.label ?? basename(path, extname(path)) });
}

/** 세 실행 경로가 같이 받는 요청 부분(개수·고른 엔진). */
const asked = (deps: Deps, dto: Pick<RunDto, 'count' | 'engine'>) => ({
  ...runOn(deps.engines, dto.engine),
  count: dto.count,
});

export const runWorkflow = (deps: Deps, id: string, dto: RunDto, require: RequirePro = () => {}) =>
  execute(deps, { workflow: id, values: dto.values ?? {}, ...asked(deps, dto) }, require);

/** CUS-001: 공개한 칸(exposed)만 바꿀 수 있다. */
function customPlan(store: Store, id: string, values: Record<string, unknown> = {}, open?: readonly string[]): RunPlan {
  const c = getCustom(store, id);
  const allowed = open ?? c.exposed;
  const hidden = Object.keys(values).filter((k) => !allowed.includes(k));
  if (hidden.length) throw new HttpError(400, `not exposed: ${hidden.join(', ')}`, 'request.invalid');
  return { workflow: c.workflow, values: { ...c.values, ...values }, label: c.name, custom: c.id };
}

export const runCustom = (deps: Deps, id: string, dto: RunDto, require: RequirePro = () => {}) =>
  execute(deps, { ...customPlan(deps.store, id, dto.values), ...asked(deps, dto) }, require);

/** SHARE-001: 참여자가 바꿀 칸. 방장 옵션 시트와 같은 읽기(getWorkflowDetail)에서 안전한 것만 거른다. */
export async function memberOptions(deps: Deps, id: string): Promise<WorkflowOptionDto[]> {
  const c = getCustom(deps.store, id);
  const detail = await getWorkflowDetail(deps, c.workflow, c.values);
  return memberEditable(detail.options, c.exposed);
}

/** SHARE-008: 참여자 실행. 봉인 공개키가 없으면 409(5). 바꿀 수 있는 칸은 memberOptions와 같다. */
export async function runMember(deps: Deps, sealKey: SealKeyDto | undefined, dto: MemberRunDto, require: RequirePro) {
  if (!sealKey) throw new HttpError(409, 'member seal key required', 'share.notAllowed');
  const open = (await memberOptions(deps, dto.workflowId)).map((o) => o.key);
  const plan = customPlan(deps.store, dto.workflowId, dto.values, open);
  return execute(deps, { ...plan, ...asked(deps, dto), sealTo: sealKey }, require);
}

/** 고른 엔진. 없으면 워크플로가 놓인 엔진. 등록되지 않은 엔진은 400(목록 밖 id는 거절). */
function runOn(engines: EngineSource, id: string | undefined): Pick<RunPlan, 'runOn'> {
  if (id === undefined) return {};
  const engine = engines.get(id);
  if (!engine) throw new HttpError(400, `unknown engine: ${id}`, 'request.invalid');
  return { runOn: engine };
}

/** 값을 그래프에 바로 넣을 값과 엔진에 올릴 이미지 입력으로 나눈다. */
async function splitInputs(deps: Deps, options: readonly WorkflowOption[], values: Record<string, unknown>) {
  const kinds = new Map(options.map((o) => [o.key, o.kind]));
  const plain: Record<string, unknown> = {};
  const images = new Map<string, Awaited<ReturnType<typeof loadInput>>>();
  for (const [key, value] of Object.entries(values)) {
    if (kinds.get(key) !== 'image' || typeof value !== 'object') {
      plain[key] = value;
      continue;
    }
    const input = v.safeParse(ImageInput, value);
    if (!input.success) throw new HttpError(400, `${key}: image input must be {asset} or {upload}`, 'request.invalid');
    images.set(key, await loadInput(deps.store, input.output, deps.engines.list()));
  }
  return { plain, images };
}

/** 실행: 워크플로가 놓인 엔진에서만 돌린다. 이미지 값은 그 엔진에 올리고, 시드는 장마다 새로 뽑는다. */
async function run(
  deps: Deps,
  engine: ComfyPort,
  { prompt, options, values }: Loaded,
  plan: RunPlan & { label: string },
): Promise<JobDto[]> {
  const { plain, images } = await splitInputs(deps, options, values);
  const base = apply(prompt, plain);
  const seeds = options.filter((o) => o.role === 'seed' && !(o.key in values)).map((o) => o.key);
  const first = images.values().next().value;
  const size = sizeOf(base, first);
  const ensureInput = createInputUploader(engine, deps.store);
  const shown = promptOf(base, options) || plan.label;
  const { sealTo } = plan;
  const jobs = await enqueue(deps, {
    pool: await candidates([engine], engine.id),
    count: plan.count ?? 1,
    fields: {
      // SHARE-008 4: 참여자 프롬프트는 기록에 평문으로 남기지 않는다(봉인한 설정에만).
      prompt: sealTo ? plan.label : shown,
      model: plan.label,
      aspect: nearestAspect(size.width, size.height),
      ...size,
      workflow: plan.workflow,
      ...(plan.custom ? { custom: plan.custom } : {}),
      ...(first ? { sourceId: first.id } : {}),
      ...(sealTo ? { sealTo } : {}),
    },
    submit: async (e, seed) => {
      const per: Record<string, unknown> = Object.fromEntries(seeds.map((k) => [k, seed]));
      for (const [key, img] of images) {
        per[key] = img.engineInput ?? (await ensureInput(img.bytes, img.name));
      }
      const graph = apply(base, per);
      return e.submitGraph(sealTo ? withoutDiskOutputs(graph) : graph);
    },
  });
  if (sealTo) {
    const settings = new TextEncoder().encode(JSON.stringify({ prompt: shown, values }));
    for (const job of jobs) saveSealed(deps.store, sealTo, job.id, deps.now(), settings);
  }
  return jobs;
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
