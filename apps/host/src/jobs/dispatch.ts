// HOST-002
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

export async function candidates(engines: readonly ComfyPort[], pinned?: string): Promise<Candidate[]> {
  if (pinned && !engines.some((e) => e.id === pinned))
    throw new HttpError(400, `unknown engine: ${pinned}`, 'request.invalid');
  const probed = await Promise.all(
    engines
      .filter((e) => e.role !== 'worker' && (!pinned || e.id === pinned)) // HOST-006: 일꾼은 RemoteWorker 몫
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

function assign(pool: Candidate[]): ComfyPort {
  let best = pool[0] as Candidate;
  for (const c of pool) if (c.load < best.load) best = c;
  best.load++;
  return best.engine;
}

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
type JobFields = Omit<
  JobRecord,
  'id' | 'engine' | 'status' | 'progress' | 'assetIds' | 'createdAt' | 'promptId' | 'seed'
>;

// HOST-002: 실패 시 이미 넣은 장을 취소한 뒤 모두 성공했을 때만 일괄 기록(GPU 고아 작업 방지).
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
