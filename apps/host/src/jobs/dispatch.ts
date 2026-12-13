// 엔진 고르기와 넣기(HOST-002): 워크플로·커스텀 실행이 쓴다.
import { randomUUID } from 'node:crypto';
import type { JobDto } from '@bitten/contracts';
import { type ComfyPort, PromptRejected } from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { HttpError, messageOf } from '../errors.ts';
import type { JobRecord, Store } from '../store.ts';
import { toJobDto } from './record.ts';

interface Candidate {
  engine: ComfyPort;
  load: number;
}

/** HOST-002: up 엔진 후보와 현재 부하. 순서는 BITTEN_ENGINES 순서(동률이면 앞이 주력). pinned면 그 엔진만. */
export async function candidates(engines: readonly ComfyPort[], pinned?: string): Promise<Candidate[]> {
  if (pinned && !engines.some((e) => e.id === pinned))
    throw new HttpError(400, `unknown engine: ${pinned}`, 'request.invalid');
  const probed = await Promise.all(
    engines
      .filter((e) => !pinned || e.id === pinned)
      .map(async (engine) => ({
        engine,
        health: await engine.health().catch(() => ({ state: 'down' as const, queue: 0 })),
      })),
  );
  const up = probed.filter((p) => p.health.state === 'up');
  if (!up.length)
    throw new HttpError(503, pinned ? `engine ${pinned} is down` : 'no engine available', 'engine.unreachable');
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
  throw new HttpError(503, `all engines refused: ${messageOf(last)}`, 'run.rejected', { reason: messageOf(last) });
}

export type JobDeps = { engines: EngineSource; store: Store; now: () => number; random: () => number };
/** 작업마다 달라지는 기록 필드. 공통 필드(id·엔진·상태·시각·시드)는 enqueue가 채운다. */
type JobFields = Omit<
  JobRecord,
  'id' | 'engine' | 'status' | 'progress' | 'assetIds' | 'createdAt' | 'promptId' | 'seed'
>;

/**
 * 워크플로·커스텀 실행의 공통 골격(Template Method): 장마다 시드를 정하고, 한가한 엔진에 넣고(HOST-002), 기록한다.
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
