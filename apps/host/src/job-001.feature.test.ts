import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import type { JobDto } from '@bitten/contracts';
import { type ComfyPort, executionErrorText } from '@bitten/domain';
import { expect } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { createReconciler } from './jobs/reconcile.ts';
import { toJobDto } from './jobs/record.ts';
import { createMemoryStore, type JobRecord } from './store.ts';

// JOB-001 사례의 정본은 features/JOB-001.feature.
const feature = await loadFeature('apps/host/features/JOB-001.feature');

const job = (over: Partial<JobRecord>): JobRecord => ({
  id: 'j1',
  promptId: 'p1',
  seed: 1,
  prompt: 'x',
  model: 'x',
  aspect: '1:1',
  width: 8,
  height: 8,
  engine: 'a',
  status: 'queued',
  progress: 0,
  assetIds: [],
  createdAt: 0,
  ...over,
});

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    '관측 사이에 엔진에서 바로 실패한 작업은 대기 중에 머물지 않고 실패와 까닭이 보인다',
    ({ Given, When, Then }) => {
      const store = createMemoryStore();
      Given('대기 중인 작업이 있다', () => store.saveJob(job({})));
      When('엔진이 실행 중을 보이기 전에 "UNETLoader" 노드 오류로 끝났다고 알린다', async () => {
        const error =
          executionErrorText([['execution_error', { node_type: 'UNETLoader', exception_message: 'OOM' }]]) ?? '';
        const engine: ComfyPort = {
          ...createFakeComfy('a'),
          observe: async (ids) => new Map(ids.map((id) => [id, { status: 'failed', progress: 0, images: [], error }])),
        };
        await createReconciler(store, createEngineRegistry([engine]), () => 1).tick();
      });
      Then('작업은 실패로 기록되고 까닭은 "UNETLoader: OOM"이다', () => {
        expect(store.getJob('j1')).toMatchObject({ status: 'failed', error: 'UNETLoader: OOM' });
      });
    },
  );

  Scenario('예전에 엔진 원문 그대로 저장된 실패 까닭도 한 줄로 읽힌다', ({ Given, When, Then }) => {
    let record: JobRecord;
    let dto: JobDto;
    Given('엔진 메시지를 이어 붙인 원문 까닭으로 실패한 작업이 저장돼 있다', () => {
      const raw =
        '["execution_start",{"prompt_id":"p1"}]; ["execution_error",{"node_type":"UNETLoader","exception_message":"OOM"}]';
      record = job({ status: 'failed', error: raw });
    });
    When('작업 목록을 내보낸다', () => {
      dto = toJobDto(record);
    });
    Then('까닭은 "UNETLoader: OOM"이다', () => expect(dto.error).toBe('UNETLoader: OOM'));
  });
});
