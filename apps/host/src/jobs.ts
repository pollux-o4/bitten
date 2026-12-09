// 작업 오케스트레이션: 제출, 폴링(tick), 취소, 에셋 생성.
import { randomUUID } from 'node:crypto';
import { MODEL_PRESETS as PRESETS, TASKS } from '@bitten/comfy';
import type { CreateEditDto, CreateJobDto, ErrorCode, ImageInput, JobDto, ModelDto, TaskDto } from '@bitten/contracts';
import {
  type ComfyPort,
  editSize,
  etaOf,
  judge,
  LOST_ERROR,
  nearestAspect,
  nextStatus,
  type Observation,
  type RunState,
  sizeFor,
} from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { imageInfo } from './image.ts';
import { createInputUploader, type InputUploader } from './input-upload.ts';
import type { JobRecord, Store } from './store.ts';

export class HttpError extends Error {
  readonly status: number;
  /** goal-copy/m1: 화면 문구를 고를 코드. 없으면 web이 상태 코드로 일반 문구를 쓴다. */
  readonly code: ErrorCode | undefined;
  constructor(status: number, message: string, code?: ErrorCode) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const MODEL_PRESETS: Record<string, ModelDto> = Object.fromEntries(
  Object.values(PRESETS).map(({ id, label, steps }) => [id, { id, label, steps }]),
);

export const TASK_LIST: TaskDto[] = Object.values(TASKS).map(({ id, label, model, needsReference, needsPrompt }) => ({
  id,
  label,
  model,
  needsReference,
  needsPrompt,
}));

const TERMINAL = new Set(['done', 'failed', 'canceled']);

export const toJobDto = ({ promptId: _p, seed: _s, since: _t, ...dto }: JobRecord): JobDto => dto;

interface Candidate {
  engine: ComfyPort;
  load: number;
}

export type Offers = (e: ComfyPort) => Promise<readonly string[]>;
const byModel: Offers = (e) => e.models();
const byTask: Offers = (e) => e.tasks();

/** HOST-002: 요청한 모델(또는 작업)을 가진 up 엔진 후보와 현재 부하. 순서는 BITTEN_ENGINES 순서(동률이면 앞이 주력). */
export async function candidates(
  engines: readonly ComfyPort[],
  offers: Offers,
  want: string,
  pinned?: string,
): Promise<Candidate[]> {
  if (pinned && !engines.some((e) => e.id === pinned)) throw new HttpError(400, `unknown engine: ${pinned}`);
  const probed = await Promise.all(
    engines
      .filter((e) => !pinned || e.id === pinned)
      .map(async (engine) => {
        const [health, models] = await Promise.all([
          engine.health().catch(() => ({ state: 'down' as const, queue: 0 })),
          offers(engine).catch(() => [] as readonly string[]),
        ]);
        return { engine, health, has: models.includes(want) };
      }),
  );
  const withModel = probed.filter((p) => p.has);
  if (!withModel.length)
    throw new HttpError(
      400,
      `${offers === byTask ? 'unavailable task' : 'unknown model'}: ${want}${pinned ? ` on ${pinned}` : ''}`,
    );
  const up = withModel.filter((p) => p.health.state === 'up');
  if (!up.length) throw new HttpError(503, pinned ? `engine ${pinned} is down` : 'no engine available');
  return up.map((p) => ({ engine: p.engine, load: p.health.queue }));
}

/** 가장 한가한 후보(동률이면 앞). 고른 후보의 부하를 1 올린다. */
function assign(pool: Candidate[]): ComfyPort {
  let best = pool[0] as Candidate;
  for (const c of pool) if (c.load < best.load) best = c;
  best.load++;
  return best.engine;
}

/** 한가한 엔진부터 넣고, 거절(503 등)하면 그 엔진을 이번 요청에서 빼고 다음 엔진에 넣는다(HOST-002). */
async function submitSomewhere(
  pool: Candidate[],
  submit: (engine: ComfyPort) => Promise<string>,
): Promise<{ engine: ComfyPort; promptId: string }> {
  let last: unknown;
  while (pool.length) {
    const engine = assign(pool);
    try {
      return { engine, promptId: await submit(engine) };
    } catch (err) {
      last = err;
      pool.splice(
        pool.findIndex((c) => c.engine === engine),
        1,
      );
    }
  }
  throw new HttpError(503, `all engines refused: ${last instanceof Error ? last.message : String(last)}`);
}

type Deps = { engines: EngineSource; store: Store; now: () => number; random: () => number };
/** 작업마다 달라지는 기록 필드. 공통 필드(id·엔진·상태·시각·시드)는 enqueue가 채운다. */
type JobFields = Omit<
  JobRecord,
  'id' | 'engine' | 'status' | 'progress' | 'assetIds' | 'createdAt' | 'promptId' | 'seed'
>;

/**
 * 생성·편집·워크플로 실행의 공통 골격(Template Method): 장마다 시드를 정하고, 한가한 엔진에 넣고(HOST-002), 기록한다.
 * seed를 주면 장마다 +1, 없으면 장마다 새로 뽑는다.
 * 모두 넣거나 하나도 남기지 않는다: 중간에 실패하면 이미 넣은 장을 엔진에서 취소하고(보상) 던진다.
 * 기록은 모두 넣은 뒤에 한 번에 한다. 응답이 실패인데 보이지 않는 작업이 GPU에 남지 않게.
 */
export async function enqueue(
  deps: Deps,
  job: {
    pool: Candidate[];
    count: number;
    seed?: number | undefined;
    fields: JobFields;
    submit: (engine: ComfyPort, seed: number) => Promise<string>;
  },
): Promise<JobDto[]> {
  const records: JobRecord[] = [];
  const placed: Array<{ engine: ComfyPort; promptId: string }> = [];
  try {
    for (let i = 0; i < job.count; i++) {
      const seed = job.seed !== undefined ? job.seed + i : Math.floor(deps.random() * 2 ** 31);
      const { engine, promptId } = await submitSomewhere(job.pool, (e) => job.submit(e, seed));
      placed.push({ engine, promptId });
      records.push({
        ...job.fields,
        id: randomUUID(),
        engine: engine.id,
        status: 'queued',
        progress: 0,
        assetIds: [],
        createdAt: deps.now(),
        promptId,
        seed,
      });
    }
  } catch (err) {
    await Promise.all(placed.map((p) => p.engine.cancel(p.promptId).catch(() => {})));
    throw err;
  }
  for (const record of records) deps.store.saveJob(record);
  return records.map(toJobDto);
}

export async function submitJobs(deps: Deps, input: CreateJobDto): Promise<JobDto[]> {
  const pool = await candidates(deps.engines.list(), byModel, input.model, input.engine);
  const { width, height } = sizeFor(input.aspect);
  return enqueue(deps, {
    pool,
    count: input.count ?? 1,
    seed: input.seed,
    fields: { prompt: input.prompt, model: input.model, aspect: input.aspect, width, height },
    submit: (e, seed) => e.submit(input.model, { prompt: input.prompt, width, height, seed, batch: 1 }),
  });
}

interface Loaded {
  id: string;
  bytes: Uint8Array;
  name: string;
  width: number;
  height: number;
  engineInput?: string;
}

/** EDIT-002: 갤러리 결과나 올린 파일을 바이트·크기로 읽는다. engineInput은 엔진 쪽 파일 이름을 그대로 쓴다. */
/** engines: 엔진 input/ 파일(engineInput)을 읽을 후보. 처음 읽히는 엔진의 바이트로 실제 크기를 잰다. */
export async function loadInput(
  store: Store,
  input: ImageInput,
  engines: readonly Pick<ComfyPort, 'image'>[] = [],
): Promise<Loaded> {
  if ('engineInput' in input) {
    // 엔진 input/ 안의 파일 이름만 받는다(하위 폴더 허용, 경로 탈출·절대 경로 거부).
    const n = input.engineInput;
    if (!n || n.startsWith('/') || n.includes('\\') || n.split('/').some((p) => p === '..' || p === '')) {
      throw new HttpError(400, 'invalid engine input name', 'input.missing');
    }
    const slash = n.lastIndexOf('/');
    const ref = { filename: n.slice(slash + 1), subfolder: slash < 0 ? '' : n.slice(0, slash), type: 'input' };
    for (const engine of engines) {
      const bytes = await engine.image(ref).catch(() => undefined);
      const info = bytes && imageInfo(bytes);
      if (info)
        return { id: n, bytes: new Uint8Array(0), name: n, width: info.width, height: info.height, engineInput: n };
    }
    throw new HttpError(404, `engine input not found: ${n}`, 'input.missing');
  }
  const id = 'asset' in input ? input.asset : input.upload;
  if ('asset' in input && !store.assets.get(id)) throw new HttpError(404, `asset not found: ${id}`);
  if ('upload' in input && !id.startsWith(UPLOAD_PREFIX)) throw new HttpError(404, `upload not found: ${id}`);
  const bytes = await store.readImage(id);
  if (!bytes) throw new HttpError(404, `image not found: ${id}`);
  const info = imageInfo(bytes);
  if (!info) throw new HttpError(415, `not an image: ${id}`);
  return {
    id,
    bytes,
    name: `${id}.${info.type === 'jpeg' ? 'jpg' : info.type}`,
    width: info.width,
    height: info.height,
  };
}

/** 올린 파일 id 접두. 에셋 id(uuid)와 섞이지 않는다. */
export const UPLOAD_PREFIX = 'up-';

/** EDIT-001: 편집 작업 제출. 엔진을 고른 뒤 그 엔진에 입력을 올리고 그래프를 넣는다. */
export async function submitEdits(deps: Deps, input: CreateEditDto): Promise<JobDto[]> {
  const task = TASKS[input.task];
  if (!task) throw new HttpError(400, `unknown task: ${input.task}`);
  const prompt = input.prompt ?? '';
  if (task.needsPrompt && !prompt) throw new HttpError(400, `${task.label}: 지시가 필요하다`);
  if (task.needsReference && !input.reference) throw new HttpError(400, `${task.label}: 참고 이미지가 필요하다`);
  const engines = deps.engines.list().filter((e) => !input.engine || e.id === input.engine);
  const source = await loadInput(deps.store, input.source, engines);
  const reference = input.reference ? await loadInput(deps.store, input.reference, engines) : undefined;
  const pool = await candidates(deps.engines.list(), byTask, task.id, input.engine);
  const { width, height } = editSize(source.width, source.height);
  const uploaders = new Map<ComfyPort, InputUploader>();
  const uploaderOf = (e: ComfyPort) => {
    let u = uploaders.get(e);
    if (!u) {
      u = createInputUploader(e, deps.store);
      uploaders.set(e, u);
    }
    return u;
  };
  return enqueue(deps, {
    pool,
    count: input.count ?? 1,
    seed: input.seed,
    fields: {
      prompt: prompt || task.label,
      model: task.model,
      aspect: nearestAspect(width, height),
      width,
      height,
      task: task.id,
      sourceId: source.id,
    },
    submit: async (e, seed) => {
      const upload = uploaderOf(e);
      const put = async (img: Loaded) => ({
        name: img.engineInput ?? (await upload(img.bytes, img.name)),
        width: img.width,
        height: img.height,
      });
      return e.submitEdit({
        task: task.id,
        prompt,
        seed,
        width,
        height,
        source: await put(source),
        ...(reference ? { reference: await put(reference) } : {}),
      });
    },
  });
}

/** 엔진이 취소를 확인해야 canceled로 기록한다. 확인 못 하면 502로 알리고 작업은 그대로 둔다(GPU에 남은 채 취소로 보이지 않게). */
export async function cancelJob(store: Store, engines: EngineSource, id: string): Promise<JobDto> {
  const job = store.getJob(id);
  if (!job) throw new HttpError(404, 'job not found');
  if (TERMINAL.has(job.status)) return toJobDto(job);

  const engine = engines.get(job.engine);
  try {
    await engine?.cancel(job.promptId);
  } catch (err) {
    throw new HttpError(502, `engine did not confirm cancel: ${messageOf(err)}`);
  }
  const updated: JobRecord = { ...idle(job), status: 'canceled' };
  store.saveJob(updated);
  return toJobDto(updated);
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** 실행 중에만 의미 있는 필드(JOB-002)를 뺀다. */
function idle({ step: _a, steps: _b, eta: _c, preview: _d, since: _e, ...rest }: JobRecord): JobRecord {
  return rest;
}

/**
 * 조정 루프(JOB-001): 엔진이 정본, 기록은 그 사본. 엔진마다 한 번 관측하고(observe) 작업마다 판정(judge)해 맞춘다.
 * lastSeen(엔진이 마지막으로 작업을 보여 준 시각)은 메모리에만 둔다. 매 회차 저장하지 않기 위해서이며,
 * 처음 만난 작업은 그 시각부터 센다(재시작 직후 바로 버리지 않는다).
 */
export function createReconciler(store: Store, engines: EngineSource, now: () => number = Date.now) {
  const lastSeen = new Map<string, number>();

  /** engine이 없으면(구성에서 빠짐) 관측은 늘 실패이므로 seen에 닿지 않는다. */
  async function settle(engine: ComfyPort | undefined, job: JobRecord, obs: Observation, at: number): Promise<void> {
    const verdict = judge(obs, lastSeen.get(job.id) ?? at, at); // ?? at: tick이 먼저 채우므로 닿지 않는다(타입용)
    if (verdict.kind === 'wait') return;
    if (verdict.kind === 'abandon' || !engine) {
      // 엔진에 닿으면 치운다. 닿지 않으면 할 수 있는 게 없다(엔진이 돌아오면 그쪽 기록으로 끝난다).
      await engine?.cancel(job.promptId).catch(() => {});
      store.saveJob({ ...idle(job), status: 'failed', error: verdict.kind === 'abandon' ? verdict.error : LOST_ERROR });
      return;
    }
    try {
      await apply(store, engine, job, verdict.state, at);
      lastSeen.set(job.id, at);
    } catch (err) {
      // 결과 내려받기 실패 등은 관측 실패와 같게 다룬다: 유예 안에서는 다음 회차에 다시.
      await settle(engine, job, err instanceof Error ? err : new Error(messageOf(err)), at);
    }
  }

  return {
    async tick(): Promise<void> {
      const active = store.listJobs().filter((j) => !TERMINAL.has(j.status));
      const at = now();
      // 끝난 작업은 잊고, 처음 만난 작업은 지금부터 유예를 센다. O(활성 + 기억).
      const ids = new Set(active.map((j) => j.id));
      for (const id of lastSeen.keys()) if (!ids.has(id)) lastSeen.delete(id);
      for (const id of ids) if (!lastSeen.has(id)) lastSeen.set(id, at);
      await Promise.all(
        [...groupBy(active, (j) => j.engine)].map(async ([engineId, jobs]) => {
          // 구성에서 빠진 엔진도 닿지 않는 엔진과 같다: 재시작·설정 실수 한 번에 작업을 굳히지 않고 유예를 준다.
          const engine = engines.get(engineId);
          const seen = engine
            ? await engine.observe(jobs.map((j) => j.promptId)).catch((err: unknown) => new Error(messageOf(err)))
            : new Error(`engine ${engineId} not configured`);
          await Promise.all(
            jobs.map((job) => settle(engine, job, seen instanceof Error ? seen : seen.get(job.promptId), at)),
          );
        }),
      );
    },
  };
}

function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/** 관측한 상태를 기록에 반영한다. done이면 결과를 모두 받은 뒤에야 저장한다(일부만 저장된 채 재시도하지 않게). */
async function apply(store: Store, engine: ComfyPort, job: JobRecord, state: RunState, at: number): Promise<void> {
  const status = nextStatus(job.status, state.status);
  if (status === 'done') {
    const images = await Promise.all(state.images.map((ref) => engine.image(ref)));
    const assetIds: string[] = [];
    for (const bytes of images) {
      const assetId = randomUUID();
      await store.assets.put(
        {
          id: assetId,
          jobId: job.id,
          prompt: job.prompt,
          model: job.model,
          width: job.width,
          height: job.height,
          seed: job.seed,
          createdAt: at,
          favorite: false,
          location: 'library',
          ...(job.task ? { task: job.task } : {}),
          ...(job.sourceId ? { sourceId: job.sourceId } : {}),
        },
        bytes,
      );
      assetIds.push(assetId);
    }
    store.saveJob({ ...idle(job), status: 'done', progress: 1, assetIds });
    return;
  }
  if (status === 'failed') {
    store.saveJob({ ...idle(job), status: 'failed', error: state.error ?? 'engine failed' });
    return;
  }
  const next: JobRecord = { ...idle(job), status, progress: Math.max(job.progress, state.progress) };
  if (state.step !== undefined && state.steps) {
    const since = job.since ?? { step: state.step, at };
    const eta = etaOf({ step: state.step, steps: state.steps }, since, at);
    Object.assign(next, { step: state.step, steps: state.steps, since }, eta === undefined ? {} : { eta });
  }
  if (engine.preview(job.promptId)) next.preview = true;
  if (JSON.stringify(next) !== JSON.stringify(job)) store.saveJob(next);
}
