// 엔진 고르기와 넣기(HOST-002): 생성·편집·워크플로 실행이 함께 쓴다.
import { randomUUID } from 'node:crypto';
import type { CreateJobDto, JobDto } from '@bitten/contracts';
import { type ComfyPort, PromptRejected, sizeFor } from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { HttpError, messageOf } from '../errors.ts';
import type { JobRecord, Store } from '../store.ts';
import { toJobDto } from './record.ts';

interface Candidate {
  engine: ComfyPort;
  load: number;
}

export type Offers = (e: ComfyPort) => Promise<readonly string[]>;
const byModel: Offers = (e) => e.models();
export const byTask: Offers = (e) => e.tasks();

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
  if (last instanceof PromptRejected) throw new HttpError(422, last.message, 'run.rejected', { reason: last.message });
  throw new HttpError(503, `all engines refused: ${messageOf(last)}`);
}

export type JobDeps = { engines: EngineSource; store: Store; now: () => number; random: () => number };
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
  deps: JobDeps,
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

export async function submitJobs(deps: JobDeps, input: CreateJobDto): Promise<JobDto[]> {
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
