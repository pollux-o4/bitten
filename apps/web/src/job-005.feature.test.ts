import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { EngineDto, JobDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { type QueueSummary, summarizeQueue } from './lib/queue';

// JOB-005 사례의 정본은 features/JOB-005.feature.
const feature = await loadFeature('apps/web/features/JOB-005.feature');

const job = (id: string, status: JobDto['status'], createdAt = 0): JobDto => ({
  id,
  prompt: '',
  model: '',
  aspect: '1:1',
  width: 1,
  height: 1,
  engine: 'a',
  status,
  progress: 0,
  assetIds: [],
  createdAt,
});
const engine = (queue: number): EngineDto => ({ id: 'a', label: 'a', state: 'up', queue });

describeFeature(feature, ({ Scenario }) => {
  let jobs: JobDto[] = [];
  let engines: EngineDto[] = [];
  let s: QueueSummary;
  const summarize = () => {
    s = summarizeQueue(jobs, engines);
  };

  Scenario('엔진 대기열에서 bitten 작업을 빼 바깥 작업만 센다', ({ Given, When, Then }) => {
    Given('엔진 대기열 5건 중 bitten 작업이 진행 1건·대기 1건', () => {
      jobs = [job('r', 'running'), job('w', 'queued')];
      engines = [engine(5)];
    });
    When('대기열을 요약하면', summarize);
    Then('바깥 작업 3건, 전체 5건이다', () => {
      expect([s.outside, s.total]).toEqual([3, 5]);
    });
  });

  Scenario('줄은 진행 중 먼저, 같은 상태는 넣은 순이다', ({ Given, When, Then }) => {
    Given('bitten 작업이 대기(2)·진행(3)·대기(1)', () => {
      jobs = [job('w2', 'queued', 2), job('r3', 'running', 3), job('w1', 'queued', 1)];
      engines = [engine(3)];
    });
    When('대기열을 요약하면', summarize);
    Then('줄 순서는 진행(3)·대기(1)·대기(2)다', () => {
      expect(s.lineup.map((j) => j.id)).toEqual(['r3', 'w1', 'w2']);
    });
  });

  Scenario('엔진이 아직 못 본 작업이 있어도 음수가 되지 않는다', ({ Given, When, Then }) => {
    Given('엔진 대기열 0건에 bitten 대기 1건', () => {
      jobs = [job('w', 'queued')];
      engines = [engine(0)];
    });
    When('대기열을 요약하면', summarize);
    Then('바깥 작업 0건, 전체 1건이다', () => {
      expect([s.outside, s.total]).toEqual([0, 1]);
    });
  });
});
