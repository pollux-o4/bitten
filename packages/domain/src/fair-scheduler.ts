// JOB-004 · ADR-0031: 방치형 에너지 게이지 + 2-Tier CFS 공정 GPU 스케줄러.
// 외부 의존 없음(domain-no-external). 시간·감쇠 계산은 O(1) 지연 평가(lazy evaluation).

export interface FairSchedulerPolicy {
  readonly energyCapSec: number;
  readonly initialEnergySec: number;
  readonly maxQueuedPerUser: number;
  readonly modelLocalityDiscount: number; // 0..1 (예: 0.2 = 20% 할인)
  readonly vruntimeHalfLifeSec: number; // 지수 감쇠 반감기(초), 0이면 감쇠 없음
}

export const DEFAULT_FAIR_POLICY: FairSchedulerPolicy = {
  energyCapSec: 60,
  initialEnergySec: 30,
  maxQueuedPerUser: 2,
  modelLocalityDiscount: 0.2,
  vruntimeHalfLifeSec: 600,
};

export interface CostInput {
  readonly actualSec: number;
  readonly estimatedSec: number;
  readonly modelId?: string | undefined;
  readonly lastModelId?: string | undefined;
  readonly policy: FairSchedulerPolicy;
}

export interface CostOutcome {
  readonly billedSec: number;
  readonly paybackSec: number;
  readonly discounted: boolean;
}

// GoF Strategy: 비용·할인·페이백 계산 전략
export type CostStrategy = (input: CostInput) => CostOutcome;

export const defaultCostStrategy: CostStrategy = ({ actualSec, estimatedSec, modelId, lastModelId, policy }) => {
  const safeActual = Math.max(0, actualSec);
  const discounted = Boolean(modelId && lastModelId && modelId === lastModelId);
  const rate = discounted ? 1 - Math.min(1, Math.max(0, policy.modelLocalityDiscount)) : 1;
  const billedSec = round3(safeActual * rate);
  const paybackSec = round3(Math.max(0, estimatedSec - billedSec));
  return { billedSec, paybackSec, discounted };
};

// GoF Strategy: 동적 에너지 충전 속도 전략 (1 / max(1, 활성 사용자 수))
export type RegenStrategy = (activeUsers: number) => number;

export const defaultRegenStrategy: RegenStrategy = (activeUsers) => 1 / Math.max(1, activeUsers);

export interface ScheduleRequest {
  readonly jobId: string;
  readonly userId: string;
  readonly estimatedSec: number;
  readonly modelId?: string | undefined;
}

export type QueueTier = 'normal' | 'idle';

export type EnqueueResult =
  | { readonly ok: true; readonly jobId: string; readonly tier: QueueTier }
  | { readonly ok: false; readonly reason: 'queue_limit' };

export type PickedJob = ScheduleRequest & { readonly tier: QueueTier };

export interface SettleInput {
  readonly jobId: string;
  readonly outcome: 'done' | 'failed' | 'canceled';
  readonly actualSec: number;
}

export interface Settlement {
  readonly jobId: string;
  readonly userId: string;
  readonly outcome: 'done' | 'failed' | 'canceled';
  readonly tier: QueueTier;
  readonly billedSec: number;
  readonly paybackSec: number;
  readonly discounted: boolean;
  readonly refunded: boolean;
}

export interface EnergySnapshot {
  readonly userId: string;
  readonly energySec: number;
  readonly capSec: number;
  readonly regenPerSec: number;
  readonly activeUsers: number;
  readonly hotModelId?: string | undefined;
}

interface UserAccount {
  energySec: number;
  vruntimeSec: number;
  lastUpdatedMs: number;
  queuedCount: number;
}

type QueuedEntry = ScheduleRequest & { readonly enqueuedSeq: number };

const LN2 = Math.LN2;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

export class FairGpuScheduler {
  private readonly policy: FairSchedulerPolicy;
  private readonly costStrategy: CostStrategy;
  private readonly regenStrategy: RegenStrategy;
  private readonly users = new Map<string, UserAccount>();
  private readonly queue: QueuedEntry[] = [];
  private readonly running = new Map<string, PickedJob>();
  private activeUsers = 1;
  private lastModelId: string | undefined;
  private seq = 0;

  constructor(
    policy: Partial<FairSchedulerPolicy> = {},
    deps: { costStrategy?: CostStrategy; regenStrategy?: RegenStrategy } = {},
  ) {
    this.policy = { ...DEFAULT_FAIR_POLICY, ...policy };
    this.costStrategy = deps.costStrategy ?? defaultCostStrategy;
    this.regenStrategy = deps.regenStrategy ?? defaultRegenStrategy;
  }

  setActiveUsers(count: number, nowMs: number): void {
    const next = Math.max(1, Math.floor(count));
    if (next === this.activeUsers) return;
    // 충전 속도 변경 전 기존 사용자 잔액을 현재 시각으로 확정
    for (const account of this.users.values()) this.syncAccount(account, nowMs);
    this.activeUsers = next;
  }

  enqueue(req: ScheduleRequest, nowMs: number): EnqueueResult {
    const isNewUser = !this.users.has(req.userId);
    const account = this.ensureUser(req.userId, nowMs);
    if (account.queuedCount >= this.policy.maxQueuedPerUser) {
      return { ok: false, reason: 'queue_limit' };
    }

    // 슬리퍼 보정: 신규 진입 사용자가 기존 대기자의 최소 vruntime 미만으로 독점하지 않도록 보정
    if (isNewUser) {
      const minVruntime = this.minQueuedVruntime(nowMs);
      if (minVruntime !== undefined && account.vruntimeSec < minVruntime) {
        account.vruntimeSec = minVruntime;
      }
    }

    account.queuedCount++;
    this.queue.push({
      jobId: req.jobId,
      userId: req.userId,
      estimatedSec: Math.max(0, req.estimatedSec),
      modelId: req.modelId,
      enqueuedSeq: ++this.seq,
    });

    const tier = account.energySec >= req.estimatedSec ? 'normal' : 'idle';
    return { ok: true, jobId: req.jobId, tier };
  }

  pickNext(nowMs: number): PickedJob | undefined {
    if (!this.queue.length) return undefined;

    let bestNormalIdx = -1;
    let bestNormalVruntime = Number.POSITIVE_INFINITY;
    let bestIdleIdx = -1;

    for (let i = 0; i < this.queue.length; i++) {
      const entry = this.queue[i] as QueuedEntry;
      const account = this.ensureUser(entry.userId, nowMs);
      const isNormal = account.energySec >= entry.estimatedSec;

      if (isNormal) {
        if (account.vruntimeSec < bestNormalVruntime) {
          bestNormalVruntime = account.vruntimeSec;
          bestNormalIdx = i;
        }
      } else if (bestIdleIdx === -1) {
        bestIdleIdx = i;
      }
    }

    const chosenIdx = bestNormalIdx !== -1 ? bestNormalIdx : bestIdleIdx;
    const tier: 'normal' | 'idle' = bestNormalIdx !== -1 ? 'normal' : 'idle';
    const [entry] = this.queue.splice(chosenIdx, 1) as [QueuedEntry];
    const account = this.ensureUser(entry.userId, nowMs);
    account.queuedCount = Math.max(0, account.queuedCount - 1);

    const picked: PickedJob = {
      jobId: entry.jobId,
      userId: entry.userId,
      estimatedSec: entry.estimatedSec,
      modelId: entry.modelId,
      tier,
    };
    this.running.set(picked.jobId, picked);
    return picked;
  }

  settle(input: SettleInput, nowMs: number): Settlement | undefined {
    const picked = this.running.get(input.jobId);
    if (!picked) return undefined;
    this.running.delete(input.jobId);

    const account = this.ensureUser(picked.userId, nowMs);
    if (input.outcome !== 'done') {
      return {
        jobId: picked.jobId,
        userId: picked.userId,
        outcome: input.outcome,
        tier: picked.tier,
        billedSec: 0,
        paybackSec: 0,
        discounted: false,
        refunded: true,
      };
    }

    const cost = this.costStrategy({
      actualSec: input.actualSec,
      estimatedSec: picked.estimatedSec,
      modelId: picked.modelId,
      lastModelId: this.lastModelId,
      policy: this.policy,
    });

    if (picked.modelId) this.lastModelId = picked.modelId;

    // 유휴 프리 패스는 에너지 미차감, 일반 큐는 실제 비용 차감. 공정성(vruntime)은 모두 반영.
    account.vruntimeSec = round3(account.vruntimeSec + Math.max(0, input.actualSec));
    if (picked.tier === 'normal') {
      account.energySec = round3(Math.max(0, account.energySec - cost.billedSec));
    }

    return {
      jobId: picked.jobId,
      userId: picked.userId,
      outcome: 'done',
      tier: picked.tier,
      billedSec: picked.tier === 'normal' ? cost.billedSec : 0,
      paybackSec: picked.tier === 'normal' ? cost.paybackSec : 0,
      discounted: cost.discounted,
      refunded: false,
    };
  }

  energySnapshot(userId: string, nowMs: number): EnergySnapshot {
    const account = this.ensureUser(userId, nowMs);
    return {
      userId,
      energySec: round3(account.energySec),
      capSec: this.policy.energyCapSec,
      regenPerSec: round3(this.regenStrategy(this.activeUsers)),
      activeUsers: this.activeUsers,
      hotModelId: this.lastModelId,
    };
  }

  private ensureUser(userId: string, nowMs: number): UserAccount {
    let account = this.users.get(userId);
    if (!account) {
      account = {
        energySec: Math.min(this.policy.energyCapSec, this.policy.initialEnergySec),
        vruntimeSec: 0,
        lastUpdatedMs: nowMs,
        queuedCount: 0,
      };
      this.users.set(userId, account);
      return account;
    }
    this.syncAccount(account, nowMs);
    return account;
  }

  private syncAccount(account: UserAccount, nowMs: number): void {
    const elapsedSec = Math.max(0, (nowMs - account.lastUpdatedMs) / 1000);
    if (elapsedSec === 0) return;

    const regen = this.regenStrategy(this.activeUsers) * elapsedSec;
    account.energySec = Math.min(this.policy.energyCapSec, account.energySec + regen);

    if (this.policy.vruntimeHalfLifeSec > 0 && account.vruntimeSec > 0) {
      account.vruntimeSec *= Math.exp((-LN2 * elapsedSec) / this.policy.vruntimeHalfLifeSec);
    }
    account.lastUpdatedMs = nowMs;
  }

  private minQueuedVruntime(nowMs: number): number | undefined {
    let min: number | undefined;
    for (const entry of this.queue) {
      const acc = this.ensureUser(entry.userId, nowMs);
      if (min === undefined || acc.vruntimeSec < min) min = acc.vruntimeSec;
    }
    return min;
  }
}
