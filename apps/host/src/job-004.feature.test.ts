import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type EnqueueResult, FairGpuScheduler, type PickedJob, type Settlement } from '@bitten/domain';
import { expect } from 'vitest';

// JOB-004 사례의 정본은 features/JOB-004.feature.
const feature = await loadFeature('apps/host/features/JOB-004.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('1.3MP(30초)와 1MP(15초)가 섞이면 누적 점유 시간이 적은 사용자가 먼저 실행된다', ({ Given, When, Then }) => {
    let scheduler: FairGpuScheduler;
    let picked: PickedJob | undefined;

    Given('초기 에너지 60초를 가진 사용자 A와 B가 있다', () => {
      scheduler = new FairGpuScheduler({ initialEnergySec: 60, energyCapSec: 60, vruntimeHalfLifeSec: 0 });
    });

    When('A가 30초 작업을 완료하고 B가 15초 작업을 완료한 뒤 둘 다 새 작업을 제출한다', () => {
      scheduler.enqueue({ jobId: 'a1', userId: 'A', estimatedSec: 30 }, 0);
      scheduler.pickNext(0);
      scheduler.settle({ jobId: 'a1', outcome: 'done', actualSec: 30 }, 30_000);

      scheduler.enqueue({ jobId: 'b1', userId: 'B', estimatedSec: 15 }, 30_000);
      scheduler.pickNext(30_000);
      scheduler.settle({ jobId: 'b1', outcome: 'done', actualSec: 15 }, 45_000);

      scheduler.enqueue({ jobId: 'a2', userId: 'A', estimatedSec: 15 }, 45_000);
      scheduler.enqueue({ jobId: 'b2', userId: 'B', estimatedSec: 15 }, 45_000);
      picked = scheduler.pickNext(45_000);
    });

    Then('누적 점유 시간이 적은 B의 작업이 먼저 선택된다', () => {
      expect(picked?.jobId).toBe('b2');
      expect(picked?.tier).toBe('normal');
    });
  });

  Scenario('일반 큐가 비어 있으면 에너지가 부족해도 유휴 프리 패스로 실행된다', ({ Given, When, Then }) => {
    let scheduler: FairGpuScheduler;
    let picked: PickedJob | undefined;
    let settlement: Settlement | undefined;

    Given('에너지가 0초인 사용자 A가 15초 작업을 제출한다', () => {
      scheduler = new FairGpuScheduler({ initialEnergySec: 0, energyCapSec: 60 });
      scheduler.enqueue({ jobId: 'a1', userId: 'A', estimatedSec: 15 }, 0);
    });

    When('일반 큐가 비어 있는 상태에서 다음 작업을 선택한다', () => {
      picked = scheduler.pickNext(0);
      settlement = scheduler.settle({ jobId: 'a1', outcome: 'done', actualSec: 15 }, 15_000);
    });

    Then('A의 작업이 유휴 프리 패스로 선택되고 완료 후 에너지가 차감되지 않는다', () => {
      expect(picked?.tier).toBe('idle');
      expect(settlement?.billedSec).toBe(0);
    });
  });

  Scenario('직전 실행과 같은 모델을 쓰면 에너지 소비가 할인된다', ({ Given, When, Then }) => {
    let scheduler: FairGpuScheduler;
    let settlement: Settlement | undefined;

    Given('모델 M1으로 15초 작업을 완료한 직후이다', () => {
      scheduler = new FairGpuScheduler({ initialEnergySec: 60, energyCapSec: 60, modelLocalityDiscount: 0.2 });
      scheduler.enqueue({ jobId: 'j1', userId: 'A', estimatedSec: 15, modelId: 'M1' }, 0);
      scheduler.pickNext(0);
      scheduler.settle({ jobId: 'j1', outcome: 'done', actualSec: 15 }, 15_000);
    });

    When('같은 모델 M1으로 30초 작업을 완료한다', () => {
      scheduler.enqueue({ jobId: 'j2', userId: 'B', estimatedSec: 30, modelId: 'M1' }, 15_000);
      scheduler.pickNext(15_000);
      settlement = scheduler.settle({ jobId: 'j2', outcome: 'done', actualSec: 30 }, 45_000);
    });

    Then('모델 지역성 할인이 적용되어 24초만 차감된다', () => {
      expect(settlement?.discounted).toBe(true);
      expect(settlement?.billedSec).toBe(24);
      expect(settlement?.paybackSec).toBe(6);
    });
  });

  Scenario('작업이 실패하거나 취소되면 에너지를 차감하지 않고 환불한다', ({ Given, When, Then }) => {
    let scheduler: FairGpuScheduler;
    let settlement: Settlement | undefined;

    Given('에너지 30초를 가진 사용자 A의 작업이 실행 중이다', () => {
      scheduler = new FairGpuScheduler({ initialEnergySec: 30, energyCapSec: 60 });
      scheduler.enqueue({ jobId: 'j1', userId: 'A', estimatedSec: 15 }, 0);
      scheduler.pickNext(0);
    });

    When('작업이 실패로 끝난다', () => {
      settlement = scheduler.settle({ jobId: 'j1', outcome: 'failed', actualSec: 10 }, 0);
    });

    Then('환불 처리되어 에너지 30초가 그대로 유지된다', () => {
      expect(settlement?.refunded).toBe(true);
      expect(settlement?.billedSec).toBe(0);
      expect(scheduler.energySnapshot('A', 0).energySec).toBe(30);
    });
  });

  Scenario('사용자당 대기열 상한을 넘기면 거절된다', ({ Given, When, Then }) => {
    let scheduler: FairGpuScheduler;
    let third: EnqueueResult;

    Given('사용자당 최대 대기 수가 2인 스케줄러에 사용자 A가 작업 2개를 대기시켰다', () => {
      scheduler = new FairGpuScheduler({ maxQueuedPerUser: 2 });
      expect(scheduler.enqueue({ jobId: 'j1', userId: 'A', estimatedSec: 15 }, 0).ok).toBe(true);
      expect(scheduler.enqueue({ jobId: 'j2', userId: 'A', estimatedSec: 15 }, 0).ok).toBe(true);
    });

    When('사용자 A가 3번째 작업을 제출한다', () => {
      third = scheduler.enqueue({ jobId: 'j3', userId: 'A', estimatedSec: 15 }, 0);
    });

    Then('대기열 상한 초과로 거절된다', () => {
      expect(third).toEqual({ ok: false, reason: 'queue_limit' });
    });
  });
});
