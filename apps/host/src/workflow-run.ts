import { basename, extname } from 'node:path';
import {
  ImageInput,
  type JobDto,
  type MemberRunDto,
  memberKeysOf,
  type RunDto,
  type SealKeyDto,
  type WorkflowOptionDto,
} from '@bitten/contracts';
import {
  type ApiGraph,
  applyValues,
  bindWorkers,
  type ComfyPort,
  inputAt,
  mainPromptKeys,
  memberEditable,
  nearestAspect,
  PROBE_NODE,
  type ProFeature,
  pruneIdleBranches,
  type WorkflowOption,
  withoutDiskOutputs,
  withPromptProbes,
  workerTrust,
} from '@bitten/domain';
import * as v from 'valibot';
import { getCustom } from './customs.ts';
import type { EngineSource } from './engine-registry.ts';
import { HttpError, messageOf } from './errors.ts';
import { createInputUploader } from './input-upload.ts';
import { candidates, enqueue } from './jobs/dispatch.ts';
import { loadInput } from './jobs/input.ts';
import { memberBlock } from './member-output.ts';
import { saveSealed } from './seal.ts';
import type { Store } from './store.ts';
import { parseWorkflowId } from './workflow-files.ts';
import { type Loaded, loadPrompt } from './workflow-prompt.ts';
import { withoutSecrets } from './workflow-secret.ts';
import { getWorkflowDetail } from './workflows.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  now: () => number;
  random: () => number;
}

export function runGraph(graph: ApiGraph, values: Record<string, unknown>): ApiGraph {
  try {
    return pruneIdleBranches(applyValues(graph, values));
  } catch (err) {
    throw new HttpError(400, messageOf(err), 'request.invalid');
  }
}

export type RequirePro = (feature: ProFeature) => void;

interface RunPlan {
  workflow: string;
  values: Record<string, unknown>;
  label?: string;
  custom?: string;
  count?: number | undefined;
  runOn?: ComfyPort;
  sealTo?: SealKeyDto;
  runnerId?: string;
}

async function execute(deps: Deps, plan: RunPlan, requirePro: RequirePro): Promise<JobDto[]> {
  const { engine: source, path } = parseWorkflowId(deps.engines, plan.workflow);
  const engine = plan.runOn ?? source;
  if (deps.engines.list()[0]?.id !== engine.id) requirePro('multiEngine');
  // 워크플로 정본은 그 파일이 놓인 엔진(source)에서 읽고, 실행만 고른 엔진에서 한다.
  const loaded = await loadPrompt(deps.store, source, path, plan.workflow, plan.values, { skipEmptyImages: true });
  // SHARE-008 1: 실행할 엔진 기준으로 다시 판정, 디스크로 대신 쓰지 않는다.
  const block = plan.sealTo && (await memberBlock(engine, loaded.prompt));
  if (block) throw new HttpError(503, `member run blocked: ${block}`, 'share.nodeMissing');
  return run(deps, engine, loaded, { ...plan, label: plan.label ?? basename(path, extname(path)) });
}

const asked = (deps: Deps, dto: Pick<RunDto, 'count' | 'engine'>) => ({
  ...runOn(deps.engines, dto.engine),
  count: dto.count,
});

export const runWorkflow = (deps: Deps, id: string, dto: RunDto, requirePro: RequirePro = () => {}) =>
  execute(deps, { workflow: id, values: dto.values ?? {}, ...asked(deps, dto) }, requirePro);

function customPlan(store: Store, id: string, values: Record<string, unknown> = {}, open?: readonly string[]): RunPlan {
  const c = getCustom(store, id);
  const allowed = open ?? c.exposed;
  const hidden = Object.keys(values).filter((k) => !allowed.includes(k));
  if (hidden.length) throw new HttpError(400, `not exposed: ${hidden.join(', ')}`, 'request.invalid');
  return { workflow: c.workflow, values: { ...c.values, ...values }, label: c.name, custom: c.id };
}

export const runCustom = (deps: Deps, id: string, dto: RunDto, requirePro: RequirePro = () => {}) =>
  execute(deps, { ...customPlan(deps.store, id, dto.values), ...asked(deps, dto) }, requirePro);

export async function memberOptions(deps: Deps, id: string): Promise<WorkflowOptionDto[]> {
  const c = getCustom(deps.store, id);
  const detail = await getWorkflowDetail(deps, c.workflow, c.values);
  if (detail.memberBlock) throw new HttpError(404, `member run blocked: ${detail.memberBlock}`, 'request.invalid');
  return memberEditable(detail.options, memberKeysOf(c));
}

export async function runMember(
  deps: Deps,
  sealKey: SealKeyDto | undefined,
  dto: MemberRunDto,
  requirePro: RequirePro,
  runnerId?: string,
) {
  if (!sealKey) throw new HttpError(409, 'member seal key required', 'share.notAllowed');
  const open = await memberOptions(deps, dto.workflowId);
  const plan = customPlan(
    deps.store,
    dto.workflowId,
    dto.values,
    open.map((o) => o.key),
  );
  return execute(
    deps,
    { ...plan, ...asked(deps, dto), sealTo: sealKey, ...(runnerId ? { runnerId } : {}) },
    requirePro,
  );
}

function workerTargets(engines: EngineSource) {
  return engines.list().flatMap((e) => (e.role === 'worker' && e.url ? [{ id: e.id, url: e.url }] : []));
}

function runOn(engines: EngineSource, id: string | undefined): Pick<RunPlan, 'runOn'> {
  if (id === undefined) return {};
  const engine = engines.get(id);
  if (!engine) throw new HttpError(400, `unknown engine: ${id}`, 'request.invalid');
  return { runOn: engine };
}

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

async function run(
  deps: Deps,
  engine: ComfyPort,
  { prompt, options, values }: Loaded,
  plan: RunPlan & { label: string },
): Promise<JobDto[]> {
  const { plain, images } = await splitInputs(deps, options, values);
  const base = runGraph(prompt, plain);
  const { sealTo } = plan;
  if (sealTo) {
    const memberWorkers = deps.store.memberWorkers
      .list()
      .map((w) => ({ id: w.engineId ?? w.id, url: w.url, owner: w.memberId }));
    if (workerTrust(base, memberWorkers, plan.runnerId) === 'untrusted') {
      throw new HttpError(403, 'untrusted member worker', 'worker.untrusted');
    }
  }
  const seeds = options.filter((o) => o.role === 'seed' && !(o.key in values)).map((o) => o.key);
  const first = images.values().next().value;
  const size = sizeOf(base, first);
  const ensureInput = createInputUploader(engine, deps.store);
  const shown = shownPrompt(base, options, values) || plan.label;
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
      // WF-002 실행 기록: 워크플로 탭에서 보낸 값만 남긴다(커스텀은 커스텀이, 참여자 값은 봉인본이 가진다).
      ...(!plan.custom && !sealTo && Object.keys(plan.values).length ? { values: withoutSecrets(plan.values) } : {}),
      ...(first ? { sourceId: first.id } : {}),
      ...(sealTo ? { sealTo } : {}),
    },
    submit: async (e, seed) => {
      const per: Record<string, unknown> = Object.fromEntries(seeds.map((k) => [k, seed]));
      for (const [key, img] of images) {
        per[key] = img.engineInput ?? (await ensureInput(img.bytes, img.name));
      }
      const graph = bindWorkers(runGraph(base, per), workerTargets(deps.engines));
      if (sealTo) return e.submitGraph(withoutDiskOutputs(graph));
      // GEN-001 실제 프롬프트: 엔진에 PreviewAny가 있을 때만 실제 프롬프트 탐침을 단다.
      const probe = await e.hasNode?.(PROBE_NODE).catch(() => false);
      return e.submitGraph(probe ? withPromptProbes(graph) : graph);
    },
  });
  if (sealTo) {
    const settings = new TextEncoder().encode(JSON.stringify({ prompt: shown, values: withoutSecrets(values) }));
    for (const job of jobs) saveSealed(deps.store, sealTo, job.id, deps.now(), settings);
  }
  return jobs;
}

export function shownPrompt(
  g: ApiGraph,
  options: readonly WorkflowOption[],
  sent: Readonly<Record<string, unknown>> = {},
): string | undefined {
  const prompts = options.filter((o) => o.role === 'prompt');
  const keys = [...prompts.filter((o) => o.key in sent).map((o) => o.key), ...mainPromptKeys(prompts)];
  return keys.map((k) => String(inputAt(g, k) ?? '').trim()).find(Boolean);
}

function sizeOf(g: ApiGraph, img?: { width: number; height: number }): { width: number; height: number } {
  for (const n of Object.values(g)) {
    const { width, height } = n.inputs;
    if (typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0) return { width, height };
  }
  return img ? { width: img.width, height: img.height } : { width: 1024, height: 1024 };
}
