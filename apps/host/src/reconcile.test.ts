import { createFakeComfy } from '@bitten/comfy';
import { type ComfyPort, LOST_ERROR, SILENCE_LIMIT_MS } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { submitJobs } from './jobs/dispatch.ts';
import { cancelJob, createReconciler } from './jobs/reconcile.ts';
import { createMemoryStore } from './store.ts';

const req = { prompt: 'x', model: 'z-image-turbo', aspect: '1:1' } as const;
const depsOf = (engines: ComfyPort[]) => ({
  store: createMemoryStore(),
  engines: createEngineRegistry(engines),
  now: () => 0,
  random: () => 0.5,
});

describe('job_001 reconcile with the engine', () => {
  it('job_001_engine_blip_waits_then_abandons_and_cancels_on_engine', async () => {
    const canceled: string[] = [];
    let reachable = true;
    const fake = createFakeComfy('amd');
    const engine: ComfyPort = {
      ...fake,
      observe: (ids) => (reachable ? fake.observe(ids) : Promise.reject(new Error('ECONNRESET'))),
      cancel: async (pid) => void canceled.push(pid),
    };
    const d = depsOf([engine]);
    const [job] = await submitJobs(d, req);
    let t = 0;
    const reconciler = createReconciler(d.store, d.engines, () => t);

    await reconciler.tick(); // 엔진이 보여 줌
    reachable = false;
    t = SILENCE_LIMIT_MS - 1;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')?.status).toBe('running'); // 한 번 끊겼다고 실패하지 않는다

    t = SILENCE_LIMIT_MS;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')).toMatchObject({ status: 'failed', error: 'ECONNRESET' });
    expect(canceled).toHaveLength(1); // 엔진에 남지 않게 치운다
  });

  it('job_001_engine_missing_from_config_waits_like_unreachable', async () => {
    const fake = createFakeComfy('amd');
    const d = depsOf([fake]);
    const [job] = await submitJobs(d, req);
    const live = createEngineRegistry(); // 재시작 직후 구성에서 엔진이 잠시 빠짐
    let t = 0;
    const reconciler = createReconciler(d.store, live, () => t);

    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')?.status).toBe('queued'); // 바로 실패로 굳히지 않는다

    live.put(fake); // 엔진이 돌아오면 이어서 맞춘다
    t = SILENCE_LIMIT_MS - 1;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')?.status).not.toBe('failed');

    live.remove('amd');
    t = 2 * SILENCE_LIMIT_MS;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')).toMatchObject({ status: 'failed', error: 'engine amd not configured' });
  });

  it('job_001_job_unknown_to_engine_is_lost_not_running_forever', async () => {
    const fake = createFakeComfy('amd');
    const d = depsOf([fake]);
    const [job] = await submitJobs(d, req);
    await fake.cancel('amd-p1'); // 엔진 재시작 등으로 엔진이 작업을 잊음
    let t = 0;
    const reconciler = createReconciler(d.store, d.engines, () => t);
    await reconciler.tick();
    t = SILENCE_LIMIT_MS;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')).toMatchObject({ status: 'failed', error: LOST_ERROR });
  });

  it('job_001_result_download_failure_retries_without_partial_assets', async () => {
    const fake = createFakeComfy('amd');
    let broken = true;
    const engine: ComfyPort = {
      ...fake,
      image: (ref) => (broken ? Promise.reject(new Error('HTTP 500 /view')) : fake.image(ref)),
    };
    const d = depsOf([engine]);
    const [job] = await submitJobs(d, { ...req });
    const reconciler = createReconciler(d.store, d.engines, () => 0);
    for (let i = 0; i < 3; i++) await reconciler.tick(); // 3번째에 done이지만 받기 실패
    expect(d.store.getJob(job?.id ?? '')?.status).toBe('running');
    expect(d.store.assets.list()).toEqual([]);
    broken = false;
    await reconciler.tick();
    expect(d.store.getJob(job?.id ?? '')?.status).toBe('done');
    expect(d.store.assets.list()).toHaveLength(1);
  });

  it('job_001_cancel_not_confirmed_is_502_and_job_stays', async () => {
    const engine: ComfyPort = { ...createFakeComfy('amd'), cancel: () => Promise.reject(new Error('HTTP 500 /queue')) };
    const d = depsOf([engine]);
    const [job] = await submitJobs(d, req);
    await expect(cancelJob(d.store, d.engines, job?.id ?? '')).rejects.toMatchObject({ status: 502 });
    expect(d.store.getJob(job?.id ?? '')?.status).toBe('queued');
  });

  it('job_001_partial_batch_is_rolled_back_on_engine', async () => {
    const canceled: string[] = [];
    const fake = createFakeComfy('amd');
    let n = 0;
    const engine: ComfyPort = {
      ...fake,
      submit: (...a) => (++n === 3 ? Promise.reject(new Error('HTTP 503 /prompt')) : fake.submit(...a)),
      cancel: async (pid) => void canceled.push(pid),
    };
    const d = depsOf([engine]);
    await expect(submitJobs(d, { ...req, count: 4 })).rejects.toMatchObject({ status: 503 });
    expect(d.store.listJobs()).toEqual([]); // 실패 응답인데 보이지 않는 작업이 남지 않는다
    expect(canceled).toEqual(['amd-p1', 'amd-p2']);
  });
});
