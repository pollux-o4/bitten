// JOB-001: 엔진의 실제 상태와 작업 기록 맞추기·취소.
import { randomUUID } from 'node:crypto';
import type { JobDto } from '@bitten/contracts';
import { isActive } from '@bitten/contracts';
import { type ComfyPort, etaOf, judge, LOST_ERROR, nextStatus, type Observation, type RunState } from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { HttpError, messageOf } from '../errors.ts';
import { saveSealed } from '../seal.ts';
import type { JobRecord, Store } from '../store.ts';
import { idle, toJobDto } from './record.ts';

/** 엔진이 취소를 확인해야 canceled로 기록한다. 확인 못 하면 502로 알리고 작업은 그대로 둔다(GPU에 남은 채 취소로 보이지 않게). */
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
      await release(engine, job);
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
      const active = store.listJobs().filter(isActive);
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

/** SHARE-008 2: 참여자 작업은 끝나면(완료·실패·취소) 엔진 기록을 지운다. 지우지 못해도 결과 저장은 막지 않는다. */
const release = async (engine: ComfyPort | undefined, job: JobRecord) => {
  if (job.sealTo) await engine?.forget?.(job.promptId).catch(() => {});
};

/** 결과를 어디에 둘지(Strategy): 참여자 작업은 봉인본으로만(SHARE-008 3), 그 밖은 갤러리 자산으로. 결과 id를 돌려준다. */
type OutcomeSink = (store: Store, job: JobRecord, images: readonly Uint8Array[], at: number) => Promise<string[]>;

const toAssets: OutcomeSink = async (store, job, images, at) => {
  const ids: string[] = [];
  for (const bytes of images) {
    const id = randomUUID();
    await store.assets.put(
      {
        id,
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

/** SHARE-008: 봉인 실행인데 웹소켓 결과를 하나도 받지 못함(소켓 끊김·호스트 재시작 등). */
export const NO_OUTPUT_ERROR = 'job.noOutput';

/** 완료 결과(파일 + 웹소켓으로 받은 그림)를 모두 저장한 뒤 기록을 done으로 바꾼다. */
async function saveDone(store: Store, engine: ComfyPort, job: JobRecord, state: RunState, at: number): Promise<void> {
  const images = [...(await Promise.all(state.images.map((ref) => engine.image(ref)))), ...(state.streamed ?? [])];
  if (job.sealTo && images.length === 0) {
    store.saveJob({ ...idle(job), status: 'failed', error: NO_OUTPUT_ERROR });
    return release(engine, job);
  }
  const assetIds = await (job.sealTo ? toSealed(job.sealTo) : toAssets)(store, job, images, at);
  store.saveJob({ ...idle(job), status: 'done', progress: 1, assetIds });
  await release(engine, job);
}

/** 진행 중 상태(진행률·단계·ETA·미리보기)를 바뀐 경우에만 저장한다. */
function saveRunning(
  store: Store,
  engine: ComfyPort,
  job: JobRecord,
  state: RunState,
  at: number,
  status: JobRecord['status'],
): void {
  const next: JobRecord = { ...idle(job), status, progress: Math.max(job.progress, state.progress) };
  if (state.step !== undefined && state.steps) {
    const since = job.since ?? { step: state.step, at };
    const eta = etaOf({ step: state.step, steps: state.steps }, since, at);
    Object.assign(next, { step: state.step, steps: state.steps, since }, eta === undefined ? {} : { eta });
  }
  if (engine.preview(job.promptId)) next.preview = true;
  if (JSON.stringify(next) !== JSON.stringify(job)) store.saveJob(next);
}

/** 관측한 상태를 기록에 반영한다. done이면 결과를 모두 받은 뒤에야 저장한다(일부만 저장된 채 재시도하지 않게). */
async function apply(store: Store, engine: ComfyPort, job: JobRecord, state: RunState, at: number): Promise<void> {
  const status = nextStatus(job.status, state.status);
  if (status === 'done') return saveDone(store, engine, job, state, at);
  if (status === 'failed') {
    store.saveJob({ ...idle(job), status: 'failed', error: state.error ?? 'engine failed' });
    return release(engine, job);
  }
  saveRunning(store, engine, job, state, at, status);
}
