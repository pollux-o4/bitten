import { describe, expect, it } from 'vitest';
import { FairGpuScheduler } from './fair-scheduler.ts';

// JOB-004 핵심 불변식 단위 테스트 (파레토 최소 원칙: BDD 외 수학적·경계 불변식만 검증)
describe('job_004_fair_scheduler', () => {
  it('동적 충전 속도는 활성 사용자 수에 반비례하고 상한(Cap)을 넘지 않는다', () => {
    const s = new FairGpuScheduler({ initialEnergySec: 0, energyCapSec: 20 });
    s.setActiveUsers(10, 0);
    expect(s.energySnapshot('u1', 0).energySec).toBe(0);
    expect(s.energySnapshot('u1', 50_000).energySec).toBe(5); // 0.1/s * 50s

    s.setActiveUsers(2, 50_000);
    expect(s.energySnapshot('u1', 100_000).energySec).toBe(20); // 5 + 0.5/s * 50s -> cap 20
  });

  it('슬리퍼 보정: 오래 쉬다 진입한 사용자가 기존 대기자보다 낮은 vruntime으로 독점하지 못한다', () => {
    const s = new FairGpuScheduler({ initialEnergySec: 60, energyCapSec: 60, vruntimeHalfLifeSec: 0 });
    s.enqueue({ jobId: 'a1', userId: 'A', estimatedSec: 15 }, 0);
    s.pickNext(0);
    s.settle({ jobId: 'a1', outcome: 'done', actualSec: 30 }, 0);

    // A(vruntime=30)가 대기 중일 때 신규 사용자 B(vruntime=0) 진입 -> min_vruntime(30)으로 보정 -> 선착순 A 유지
    s.enqueue({ jobId: 'a2', userId: 'A', estimatedSec: 15 }, 0);
    s.enqueue({ jobId: 'b1', userId: 'B', estimatedSec: 15 }, 0);
    expect(s.pickNext(0)?.jobId).toBe('a2');
  });

  it('시간 감쇠: 반감기가 지나면 과거 vruntime 불이익이 절반으로 줄어든다', () => {
    const s = new FairGpuScheduler({ initialEnergySec: 60, energyCapSec: 60, vruntimeHalfLifeSec: 100 });
    s.enqueue({ jobId: 'a1', userId: 'A', estimatedSec: 15 }, 0);
    s.pickNext(0);
    s.settle({ jobId: 'a1', outcome: 'done', actualSec: 40 }, 0);

    // 100초(1 반감기) 후 A의 vruntime은 20으로 감쇠 -> B가 25초 실행하면 A(20)가 B(25)보다 우선
    s.enqueue({ jobId: 'b1', userId: 'B', estimatedSec: 15 }, 100_000);
    s.pickNext(100_000);
    s.settle({ jobId: 'b1', outcome: 'done', actualSec: 25 }, 100_000);

    s.enqueue({ jobId: 'b2', userId: 'B', estimatedSec: 15 }, 100_000);
    s.enqueue({ jobId: 'a2', userId: 'A', estimatedSec: 15 }, 100_000);
    expect(s.pickNext(100_000)?.jobId).toBe('a2');
  });
});
