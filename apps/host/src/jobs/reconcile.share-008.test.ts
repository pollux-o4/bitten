// SHARE-008: 봉인 실행이 결과 없이 끝나면 done(빈 결과)으로 숨기지 않고 실패로 알린다.
import { createFakeComfy } from '@bitten/comfy';
import type { ComfyPort } from '@bitten/domain';
import { expect, it } from 'vitest';
import { createEngineRegistry } from '../engine-registry.ts';
import { createMemoryStore } from '../store.ts';
import { createReconciler, NO_OUTPUT_ERROR } from './reconcile.ts';

it('share_008_sealed_job_without_outputs_fails', async () => {
  const fake = createFakeComfy('a');
  const engine: ComfyPort = {
    ...fake,
    observe: async (ids) => new Map(ids.map((id) => [id, { status: 'done', progress: 1, images: [] }])),
  };
  const store = createMemoryStore();
  store.saveJob({
    id: 'j1',
    promptId: 'p1',
    seed: 1,
    prompt: 'x',
    model: 'x',
    aspect: '1:1',
    width: 8,
    height: 8,
    engine: 'a',
    status: 'running',
    progress: 0.5,
    assetIds: [],
    createdAt: 0,
    sealTo: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
  });
  await createReconciler(store, createEngineRegistry([engine]), () => 1).tick();
  expect(store.getJob('j1')).toMatchObject({ status: 'failed', error: NO_OUTPUT_ERROR, assetIds: [] });
});
