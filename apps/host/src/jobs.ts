// 작업 오케스트레이션: 제출, 폴링(tick), 취소, 에셋 생성.
import { randomUUID } from 'node:crypto';
import { MODEL_PRESETS as PRESETS, TASKS } from '@bitten/comfy';
import type { AssetDto, CreateEditDto, CreateJobDto, ImageInput, JobDto, ModelDto, TaskDto } from '@bitten/contracts';
import { type ComfyPort, editSize, etaOf, nearestAspect, nextStatus, sizeFor } from '@bitten/domain';
import { imageInfo } from './image.ts';
import type { AssetRecord, JobRecord, Store } from './store.ts';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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
export const toAssetDto = ({ hidden: _h, ...dto }: AssetRecord): AssetDto => dto;

interface Candidate {
  engine: ComfyPort;
  load: number;
}

export type Offers = (e: ComfyPort) => Promise<readonly string[]>;
const byModel: Offers = (e) => e.models();
const byTask: Offers = (e) => e.tasks();

/** HOST-002: 요청한 모델(또는 작업)을 가진 up 엔진 후보와 현재 부하. 순서는 BITTEN_ENGINES 순서(동률이면 앞이 주력). */
export async function candidates(
  engines: ComfyPort[],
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

type Deps = { engines: ComfyPort[]; store: Store; now: () => number; random: () => number };
/** 작업마다 달라지는 기록 필드. 공통 필드(id·엔진·상태·시각·시드)는 enqueue가 채운다. */
type JobFields = Omit<
  JobRecord,
  'id' | 'engine' | 'status' | 'progress' | 'assetIds' | 'createdAt' | 'promptId' | 'seed'
>;

/**
 * 생성·편집·워크플로 실행의 공통 골격(Template Method): 장마다 시드를 정하고, 한가한 엔진에 넣고(HOST-002), 기록한다.
 * seed를 주면 장마다 +1, 없으면 장마다 새로 뽑는다.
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
  const created: JobDto[] = [];
  for (let i = 0; i < job.count; i++) {
    const seed = job.seed !== undefined ? job.seed + i : Math.floor(deps.random() * 2 ** 31);
    const { engine, promptId } = await submitSomewhere(job.pool, (e) => job.submit(e, seed));
    const record: JobRecord = {
      ...job.fields,
      id: randomUUID(),
      engine: engine.id,
      status: 'queued',
      progress: 0,
      assetIds: [],
      createdAt: deps.now(),
      promptId,
      seed,
    };
    deps.store.saveJob(record);
    created.push(toJobDto(record));
  }
  return created;
}

export async function submitJobs(deps: Deps, input: CreateJobDto): Promise<JobDto[]> {
  const pool = await candidates(deps.engines, byModel, input.model, input.engine);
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
}

/** EDIT-002: 갤러리 결과나 올린 파일을 바이트·크기로 읽는다. */
export async function loadInput(store: Store, input: ImageInput): Promise<Loaded> {
  const id = 'asset' in input ? input.asset : input.upload;
  if ('asset' in input && !store.getAsset(id)) throw new HttpError(404, `asset not found: ${id}`);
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
  const source = await loadInput(deps.store, input.source);
  const reference = input.reference ? await loadInput(deps.store, input.reference) : undefined;
  const pool = await candidates(deps.engines, byTask, task.id, input.engine);
  const { width, height } = editSize(source.width, source.height);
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
      const put = async (img: Loaded) => ({
        name: await e.upload(img.bytes, img.name),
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

export async function cancelJob(store: Store, engines: ComfyPort[], id: string): Promise<JobDto> {
  const job = store.getJob(id);
  if (!job) throw new HttpError(404, 'job not found');
  if (TERMINAL.has(job.status)) return toJobDto(job);

  const engine = engines.find((e) => e.id === job.engine);
  await engine?.cancel(job.promptId).catch(() => {});
  const updated: JobRecord = { ...idle(job), status: 'canceled' };
  store.saveJob(updated);
  return toJobDto(updated);
}

/** 실행 중에만 의미 있는 필드(JOB-002)를 뺀다. */
function idle({ step: _a, steps: _b, eta: _c, preview: _d, since: _e, ...rest }: JobRecord): JobRecord {
  return rest;
}

/** 실행 중인 작업을 폴링해 상태를 전이하고 완료 시 에셋을 저장한다. */
export async function tick(store: Store, engines: ComfyPort[], now: () => number = Date.now): Promise<void> {
  const active = store.listJobs().filter((j) => !TERMINAL.has(j.status));
  await Promise.all(
    active.map(async (job) => {
      const engine = engines.find((e) => e.id === job.engine);
      if (!engine) {
        store.saveJob({ ...job, status: 'failed', error: `engine ${job.engine} not found` });
        return;
      }
      try {
        const state = await engine.run(job.promptId);
        const status = nextStatus(job.status, state.status);
        if (status === 'done') {
          const assetIds: string[] = [];
          for (const ref of state.images) {
            const bytes = await engine.image(ref);
            const assetId = randomUUID();
            await store.saveImage(assetId, bytes);
            store.saveAsset({
              id: assetId,
              jobId: job.id,
              prompt: job.prompt,
              model: job.model,
              width: job.width,
              height: job.height,
              seed: job.seed,
              createdAt: now(),
              favorite: false,
              hidden: false,
              ...(job.task ? { task: job.task } : {}),
              ...(job.sourceId ? { sourceId: job.sourceId } : {}),
            });
            assetIds.push(assetId);
          }
          store.saveJob({ ...idle(job), status: 'done', progress: 1, assetIds });
        } else if (status === 'failed') {
          store.saveJob({ ...idle(job), status: 'failed', error: state.error ?? 'engine failed' });
        } else {
          const at = now();
          const next: JobRecord = { ...idle(job), status, progress: Math.max(job.progress, state.progress) };
          if (state.step !== undefined && state.steps) {
            const since = job.since ?? { step: state.step, at };
            const eta = etaOf({ step: state.step, steps: state.steps }, since, at);
            Object.assign(next, { step: state.step, steps: state.steps, since }, eta === undefined ? {} : { eta });
          }
          if (engine.preview(job.promptId)) next.preview = true;
          if (JSON.stringify(next) !== JSON.stringify(job)) store.saveJob(next);
        }
      } catch (err) {
        store.saveJob({
          ...idle(job),
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
  );
}
