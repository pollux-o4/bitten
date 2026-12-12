import { createFakeComfy } from '@bitten/comfy';
import { type ComfyPort, PromptRejected } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { HttpError } from './errors.ts';
import { runGraph } from './jobs/run.test-support.ts';
import { createMemoryStore } from './store.ts';

const deps = (engines: ComfyPort[]) => ({
  engines: createEngineRegistry(engines),
  store: createMemoryStore(),
  now: () => 1,
  random: () => 0.5,
});
const count = (jobs: { engine: string }[]) => {
  const m: Record<string, number> = {};
  for (const j of jobs) m[j.engine] = (m[j.engine] ?? 0) + 1;
  return m;
};

describe('HOST-002 엔진 배정', () => {
  it('host_002_spreads_images_across_engines_with_primary_first', async () => {
    const jobs = await runGraph(deps([createFakeComfy('amd'), createFakeComfy('nvidia')]), { count: 3 });
    expect(jobs.map((j) => j.engine)).toEqual(['amd', 'nvidia', 'amd']);
  });

  it('host_002_busy_engine_gets_fewer', async () => {
    const jobs = await runGraph(deps([createFakeComfy('amd', { queue: 3 }), createFakeComfy('nvidia')]), { count: 4 });
    expect(count(jobs)).toEqual({ nvidia: 3, amd: 1 });
  });

  it('host_002_only_up_engines', async () => {
    const down = { ...createFakeComfy('amd'), health: async () => ({ state: 'down' as const, queue: 0 }) };
    const jobs = await runGraph(deps([down, createFakeComfy('nvidia')]), { count: 2 });
    expect(count(jobs)).toEqual({ nvidia: 2 });
  });

  it('host_002_pinned_engine_unknown_is_400_and_down_is_503', async () => {
    const down = { ...createFakeComfy('amd'), health: async () => ({ state: 'down' as const, queue: 0 }) };
    const engines = [down, createFakeComfy('nvidia')];
    await expect(runGraph(deps(engines), { engine: 'amd' })).rejects.toMatchObject({ status: 503 });
    await expect(runGraph(deps(engines), { engine: 'x' })).rejects.toBeInstanceOf(HttpError);
    expect(count(await runGraph(deps(engines), { engine: 'nvidia' }))).toEqual({ nvidia: 1 });
  });

  it('host_002_submit_refusal_falls_back_to_next_engine', async () => {
    const flaky = { ...createFakeComfy('amd'), submitGraph: async () => Promise.reject(new Error('HTTP 503 /prompt')) };
    const jobs = await runGraph(deps([flaky, createFakeComfy('nvidia')]), { count: 2 });
    expect(count(jobs)).toEqual({ nvidia: 2 });
    await expect(runGraph(deps([flaky]))).rejects.toMatchObject({ status: 503 });
  });

  it('wf_002_prompt_rejected_returns_422_or_falls_back_to_next_engine', async () => {
    const rejected = {
      ...createFakeComfy('amd'),
      submitGraph: async () => Promise.reject(new PromptRejected('CreateBoundingBoxes #25: Required input is missing')),
    };
    const jobs = await runGraph(deps([rejected, createFakeComfy('nvidia')]));
    expect(jobs.map((j) => j.engine)).toEqual(['nvidia']);

    await expect(runGraph(deps([rejected]))).rejects.toMatchObject({
      status: 422,
      message: 'CreateBoundingBoxes #25: Required input is missing',
    });

    const alsoRejected = {
      ...createFakeComfy('nvidia'),
      submitGraph: async () => Promise.reject(new PromptRejected('Node #2: bad input')),
    };
    await expect(runGraph(deps([rejected, alsoRejected]))).rejects.toMatchObject({
      status: 422,
      message: 'Node #2: bad input',
    });
  });
});
