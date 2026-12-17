// JOB-005: 실행 전에 보는 대기열 요약. 전체 수는 홈 상태 칸과 같은 waitingCount(SSoT)로 센다.
import type { JobDto } from '@bitten/contracts';
import { waitingCount } from './home-layout';

export type QueueSummary = {
  /** 줄 선 내 작업: 생성 중 먼저, 같은 상태는 넣은 순. */
  lineup: JobDto[];
  /** 엔진에 있지만 내가 넣지 않은 작업 수(다른 사람·ComfyUI 직접). */
  outside: number;
  /** 엔진에 있는 전체 작업 수. 지금 실행하면 이만큼 뒤에 선다. */
  total: number;
};

const running = (j: JobDto) => (j.status === 'running' ? 0 : 1);

/** active는 이미 진행·대기만 담는다. O(A log A + E). */
export function summarizeQueue(
  active: readonly JobDto[],
  engines: readonly { id: string; queue: number }[],
): QueueSummary {
  const lineup = [...active].sort((a, b) => running(a) - running(b) || a.createdAt - b.createdAt);
  const total = waitingCount(engines, lineup);
  return { lineup, outside: total - lineup.length, total };
}
