// JOB-001
import { randomUUID } from 'node:crypto';
import type { JobDto } from '@bitten/contracts';
import { isActive, soundFields, soundInfo } from '@bitten/contracts';
import {
  type ComfyPort,
  etaOf,
  judge,
  LOST_ERROR,
  nextStatus,
  type Observation,
  type RunState,
  usedPromptOf,
} from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { HttpError, messageOf } from '../errors.ts';
import { saveSealed } from '../seal.ts';
import type { JobRecord, Store } from '../store.ts';
import { idle, toJobDto } from './record.ts';

/** 엔진이 취소를 확인해야 canceled로 기록(GPU에 남은 채 취소로 보이지 않게). */
export async function cancelJob(store: Store, engines: EngineSource, id: string): Promise<JobDto> {
  const job = store.getJob(id);
  if (!job) throw new HttpError(404, 'job not found', 'request.invalid');
  if (!isActive(job)) return toJobDto(job);

  const engine = engines.get(job.engine);
  try {
    await engine?.cancel(job.promptId);
    await release(engine, job);
  } catch (err) {
    throw new HttpError(502, `engine did not confirm cancel: ${messageOf(err)}`, 'engine.unreachable');
  }
  const updated: JobRecord = { ...idle(job), status: 'canceled' };
  store.saveJob(updated);
  return toJobDto(updated);
}

/** lastSeen은 매 회차 저장하지 않고 메모리에만 두며, 처음 만난 작업은 그 시각부터 유예를 센다. */
export function createReconciler(store: Store, engines: EngineSource, now: () => number = Date.now) {
  const lastSeen = new Map<string, number>();

  async function settle(engine: ComfyPort | undefined, job: JobRecord, obs: Observation, at: number): Promise<void> {
    const verdict = judge(obs, lastSeen.get(job.id) ?? at, at);
    if (verdict.kind === 'wait') return;
    if (verdict.kind === 'abandon' || !engine) {
      await engine?.cancel(job.promptId).catch(() => {});
      await release(engine, job);
      store.saveJob({ ...idle(job), status: 'failed', error: verdict.kind === 'abandon' ? verdict.error : LOST_ERROR });
      return;
    }
    try {
      await apply(store, engine, job, verdict.state, at);
      lastSeen.set(job.id, at);
    } catch (err) {
      await settle(engine, job, err instanceof Error ? err : new Error(messageOf(err)), at);
    }
  }

  return {
    async tick(): Promise<void> {
      const active = store.listActiveJobs().filter((j) => !j.link);
      const at = now();
      const ids = new Set(active.map((j) => j.id));
      for (const id of lastSeen.keys()) if (!ids.has(id)) lastSeen.delete(id);
      for (const id of ids) if (!lastSeen.has(id)) lastSeen.set(id, at);
      await Promise.all(
        [...groupBy(active, (j) => j.engine)].map(async ([engineId, jobs]) => {
          // 구성에서 빠진 엔진도 재시작·설정 실수에 대비해 유예를 준다.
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

// SHARE-008
const release = async (engine: ComfyPort | undefined, job: JobRecord) => {
  if (job.sealTo) await engine?.forget?.(job.promptId).catch(() => {});
};

type OutcomeSink = (
  store: Store,
  job: JobRecord,
  images: readonly Uint8Array[],
  at: number,
  texts?: readonly string[],
) => Promise<string[]>;

/** 그림은 작업 설정 크기를 그대로 쓰고, 소리만 종류 칸으로 덮는다(GAL-001 7). */
const soundOnly = (bytes: Uint8Array) => {
  const sound = soundInfo(bytes);
  return sound ? soundFields(sound) : {};
};

const toAssets: OutcomeSink = async (store, job, images, at, texts = []) => {
  const ids: string[] = [];
  const usedPrompt = usedPromptOf(texts, job.prompt);
  for (const bytes of images) {
    const id = randomUUID();
    await store.assets.put(
      {
        id,
        jobId: job.id,
        prompt: job.prompt,
        ...(usedPrompt ? { usedPrompt } : {}),
        model: job.model,
        width: job.width,
        height: job.height,
        seed: job.seed,
        createdAt: at,
        favorite: false,
        location: 'library',
        ...(job.task ? { task: job.task } : {}),
        ...(job.sourceId ? { sourceId: job.sourceId } : {}),
        ...soundOnly(bytes),
      },
      bytes,
    );
    ids.push(id);
  }
  return ids;
};

const toSealed =
  (to: NonNullable<JobRecord['sealTo']>): OutcomeSink =>
  async (store, _job, images, at) =>
    images.map((bytes) => {
      const id = randomUUID();
      saveSealed(store, to, id, at, bytes);
      return id;
    });

export const NO_OUTPUT_ERROR = 'job.noOutput';

async function saveDone(store: Store, engine: ComfyPort, job: JobRecord, state: RunState, at: number): Promise<void> {
  const images = [...(await Promise.all(state.images.map((ref) => engine.image(ref)))), ...(state.streamed ?? [])];
  if (job.sealTo && images.length === 0) {
    store.saveJob({ ...idle(job), status: 'failed', error: NO_OUTPUT_ERROR });
    return release(engine, job);
  }
  const assetIds = await (job.sealTo ? toSealed(job.sealTo) : toAssets)(store, job, images, at, state.texts);
  store.saveJob({
    ...idle(job),
    status: 'done',
    progress: 1,
    assetIds,
    startedAt: job.startedAt ?? at,
    finishedAt: at,
  });
  await release(engine, job);
}

function saveRunning(
  store: Store,
  engine: ComfyPort,
  job: JobRecord,
  state: RunState,
  at: number,
  status: JobRecord['status'],
): void {
  const next: JobRecord = { ...idle(job), status, progress: Math.max(job.progress, state.progress) };
  if (status === 'running' && next.startedAt === undefined) next.startedAt = at;
  if (state.step !== undefined && state.steps) {
    const since = job.since ?? { step: state.step, at };
    const eta = etaOf({ step: state.step, steps: state.steps }, since, at);
    Object.assign(next, { step: state.step, steps: state.steps, since }, eta === undefined ? {} : { eta });
  }
  if (engine.preview(job.promptId)) next.preview = true;
  if (JSON.stringify(next) !== JSON.stringify(job)) store.saveJob(next);
}

/** done이면 결과를 모두 받은 뒤에야 저장한다(일부만 저장된 채 재시도 방지). */
async function apply(store: Store, engine: ComfyPort, job: JobRecord, state: RunState, at: number): Promise<void> {
  const status = nextStatus(job.status, state.status);
  if (status === 'done') return saveDone(store, engine, job, state, at);
  if (status === 'failed') {
    store.saveJob({ ...idle(job), status: 'failed', error: state.error ?? 'engine failed' });
    return release(engine, job);
  }
  saveRunning(store, engine, job, state, at, status);
}
