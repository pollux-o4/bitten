import type { AddressInfo } from 'node:net';
import { createFakeComfy } from '@bitten/comfy';
import { JobDto } from '@bitten/contracts';
import * as v from 'valibot';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { submitJobs } from './jobs/dispatch.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { createMemoryStore } from './store.ts';

const tick = (
  store: Parameters<typeof createReconciler>[0],
  engines: Parameters<typeof createEngineRegistry>[0],
  now?: () => number,
) => createReconciler(store, createEngineRegistry(engines), now).tick();

const servers: Array<{ close: () => void; closeAllConnections: () => void }> = [];
afterEach(() => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
});

async function setup() {
  const engine = createFakeComfy('amd');
  const store = createMemoryStore();
  let t = 0;
  const now = () => (t += 1000);
  const server = createApp({ engines: createEngineRegistry([engine]), store, now });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  servers.push(server);
  const url = (p: string) => `http://127.0.0.1:${(server.address() as AddressInfo).port}${p}`;
  const [job] = await submitJobs(
    { engines: createEngineRegistry([engine]), store, now, random: () => 0.5 },
    { prompt: 'p', model: 'z-image-turbo', aspect: '1:1' },
  );
  if (!job) throw new Error('no job');
  return { engine, store, now, url, job };
}

describe('JOB-002 실시간 진행', () => {
  it('job_002_tick_exposes_steps_eta_and_preview', async () => {
    const { engine, store, now, url, job } = await setup();
    await tick(store, [engine], now); // 1/3
    let j = v.parse(JobDto, (await (await fetch(url('/api/jobs'))).json())[0]);
    expect([j.step, j.steps, j.eta, j.preview]).toEqual([1, 3, undefined, true]);
    await tick(store, [engine], now); // 2/3, 단계당 1초
    j = v.parse(JobDto, (await (await fetch(url('/api/jobs'))).json())[0]);
    expect([j.step, j.eta]).toEqual([2, 1]);

    const res = await fetch(url(`/api/jobs/${job.id}/preview`));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toBe('no-store');

    await tick(store, [engine], now); // done
    j = v.parse(JobDto, (await (await fetch(url('/api/jobs'))).json())[0]);
    expect([j.status, j.step, j.eta, j.preview]).toEqual(['done', undefined, undefined, undefined]);
    expect((await fetch(url(`/api/jobs/${job.id}/preview`))).status).toBe(404);
  });

  it('job_002_events_stream_jobs_on_change', async () => {
    const { engine, store, now, url } = await setup();
    const ctrl = new AbortController();
    const res = await fetch(url('/api/events'), { signal: ctrl.signal });
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    const reader = (res.body ?? new ReadableStream()).getReader();
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    expect(await read()).toMatch(/^event: jobs\ndata: \[/); // 연결 즉시 현재 목록
    await tick(store, [engine], now);
    const next = await read();
    const body = JSON.parse(next.split('data: ')[1] ?? '[]') as unknown[];
    expect(v.parse(v.array(JobDto), body)[0]?.step).toBe(1);
    ctrl.abort();
  });
});
