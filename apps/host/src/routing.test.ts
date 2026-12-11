import { createFakeComfy } from '@bitten/comfy';
import { type ComfyPort, PromptRejected } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { HttpError } from './errors.ts';
import { submitJobs } from './jobs/dispatch.ts';
import { createMemoryStore } from './store.ts';

const deps = (engines: ComfyPort[]) => ({
  engines: createEngineRegistry(engines),
  store: createMemoryStore(),
  now: () => 1,
  random: () => 0.5,
});
const req = { prompt: 'p', model: 'z-image-turbo', aspect: '1:1' as const };
const count = (jobs: { engine: string }[]) => {
  const m: Record<string, number> = {};
  for (const j of jobs) m[j.engine] = (m[j.engine] ?? 0) + 1;
  return m;
};

describe('HOST-002 엔진 배정', () => {
  it('host_002_spreads_images_across_engines_with_primary_first', async () => {
    const jobs = await submitJobs(deps([createFakeComfy('amd'), createFakeComfy('nvidia')]), { ...req, count: 3 });
    expect(jobs.map((j) => j.engine)).toEqual(['amd', 'nvidia', 'amd']);
  });

  it('host_002_busy_engine_gets_fewer', async () => {
    const jobs = await submitJobs(deps([createFakeComfy('amd', { queue: 3 }), createFakeComfy('nvidia')]), {
      ...req,
      count: 4,
    });
    expect(count(jobs)).toEqual({ nvidia: 3, amd: 1 });
  });

  it('host_002_only_engines_with_the_model', async () => {
    const engines = [createFakeComfy('amd', { models: ['krea2-turbo'] }), createFakeComfy('nvidia')];
    const jobs = await submitJobs(deps(engines), { ...req, count: 2 });
    expect(count(jobs)).toEqual({ nvidia: 2 });
    const krea = await submitJobs(deps(engines), { ...req, model: 'krea2-turbo', count: 2 });
    expect(count(krea)).toEqual({ amd: 2 });
  });

  it('host_002_pinned_engine_without_model_is_400', async () => {
    const engines = [createFakeComfy('amd', { models: ['krea2-turbo'] }), createFakeComfy('nvidia')];
    await expect(submitJobs(deps(engines), { ...req, engine: 'amd' })).rejects.toMatchObject({ status: 400 });
    await expect(submitJobs(deps(engines), { ...req, engine: 'x' })).rejects.toBeInstanceOf(HttpError);
  });

  it('host_002_submit_refusal_falls_back_to_next_engine', async () => {
    const flaky = { ...createFakeComfy('amd'), submit: async () => Promise.reject(new Error('HTTP 503 /prompt')) };
    const jobs = await submitJobs(deps([flaky, createFakeComfy('nvidia')]), { ...req, count: 2 });
    expect(count(jobs)).toEqual({ nvidia: 2 });
    await expect(submitJobs(deps([flaky]), req)).rejects.toMatchObject({ status: 503 });
  });

  it('wf_002_prompt_rejected_returns_422_or_falls_back_to_next_engine', async () => {
    const rejected = {
      ...createFakeComfy('amd'),
      submit: async () => Promise.reject(new PromptRejected('CreateBoundingBoxes #25: Required input is missing')),
    };
    const jobs = await submitJobs(deps([rejected, createFakeComfy('nvidia')]), req);
    expect(jobs.map((j) => j.engine)).toEqual(['nvidia']);

    await expect(submitJobs(deps([rejected]), req)).rejects.toMatchObject({
      status: 422,
      message: 'CreateBoundingBoxes #25: Required input is missing',
    });

    const alsoRejected = {
      ...createFakeComfy('nvidia'),
      submit: async () => Promise.reject(new PromptRejected('Node #2: bad input')),
    };
    await expect(submitJobs(deps([rejected, alsoRejected]), req)).rejects.toMatchObject({
      status: 422,
      message: 'Node #2: bad input',
    });
  });
});
