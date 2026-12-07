// 작업 오케스트레이션: 제출, 폴링(tick), 취소, 에셋 생성.
import { randomUUID } from 'node:crypto';
import { MODEL_PRESETS as PRESETS } from '@bitten/comfy';
import type { AssetDto, CreateJobDto, JobDto, ModelDto } from '@bitten/contracts';
import { type ComfyPort, etaOf, type GenParams, nextStatus, sizeFor } from '@bitten/domain';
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

const TERMINAL = new Set(['done', 'failed', 'canceled']);

export const toJobDto = ({ promptId: _p, seed: _s, since: _t, ...dto }: JobRecord): JobDto => dto;
export const toAssetDto = ({ hidden: _h, ...dto }: AssetRecord): AssetDto => dto;

interface Candidate {
  engine: ComfyPort;
  load: number;
}

/** HOST-002: 모델을 가진 up 엔진 후보와 현재 부하. 순서는 BITTEN_ENGINES 순서(동률이면 앞이 주력). */
async function candidates(engines: ComfyPort[], model: string, pinned?: string): Promise<Candidate[]> {
  if (pinned && !engines.some((e) => e.id === pinned)) throw new HttpError(400, `unknown engine: ${pinned}`);
  const probed = await Promise.all(
    engines
      .filter((e) => !pinned || e.id === pinned)
      .map(async (engine) => {
        const [health, models] = await Promise.all([
          engine.health().catch(() => ({ state: 'down' as const, queue: 0 })),
          engine.models().catch(() => [] as readonly string[]),
        ]);
        return { engine, health, has: models.includes(model) };
      }),
  );
  const withModel = probed.filter((p) => p.has);
  if (!withModel.length) throw new HttpError(400, `unknown model: ${model}${pinned ? ` on ${pinned}` : ''}`);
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
  model: string,
  params: GenParams,
): Promise<{ engine: ComfyPort; promptId: string }> {
  let last: unknown;
  while (pool.length) {
    const engine = assign(pool);
    try {
      return { engine, promptId: await engine.submit(model, params) };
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

export async function submitJobs(
  deps: { engines: ComfyPort[]; store: Store; now: () => number; random: () => number },
  input: CreateJobDto,
): Promise<JobDto[]> {
  const pool = await candidates(deps.engines, input.model, input.engine);
  const { width, height } = sizeFor(input.aspect);
  const count = input.count ?? 1;
  const created: JobDto[] = [];

  for (let i = 0; i < count; i++) {
    const seed = input.seed !== undefined ? input.seed + i : Math.floor(deps.random() * 2 ** 31);
    const params = { prompt: input.prompt, width, height, seed, batch: 1 };
    const { engine, promptId } = await submitSomewhere(pool, input.model, params);
    const record: JobRecord = {
      id: randomUUID(),
      prompt: input.prompt,
      model: input.model,
      aspect: input.aspect,
      width,
      height,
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
