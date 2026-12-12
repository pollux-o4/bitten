// GPU-001: GPU 테스트 하니스. 실행 전 점검(엔진·RAM·스왑), 실행 사이 정리(/free), 엔진 오류 한 번이면 중단.
import { readFileSync } from 'node:fs';

export interface Vitals {
  readonly up: boolean;
  readonly ramFreeGb: number;
  readonly swapUsedGb: number;
}

const MIN_RAM_GB = 8;
const MAX_SWAP_GROWTH_GB = 1;

/** 멈춰야 하면 이유, 아니면 undefined. baseline은 스위트 시작 때 잰 값. */
export function preflight(now: Vitals, baseline?: Vitals): string | undefined {
  if (!now.up) return '엔진 응답 없음(system_stats)';
  if (now.ramFreeGb < MIN_RAM_GB) return `RAM 여유 ${now.ramFreeGb.toFixed(1)}GB < ${MIN_RAM_GB}GB`;
  if (baseline && now.swapUsedGb - baseline.swapUsedGb > MAX_SWAP_GROWTH_GB)
    return `스왑 증가 ${(now.swapUsedGb - baseline.swapUsedGb).toFixed(1)}GB`;
  return undefined;
}

/** 엔진과 이 기계(엔진은 로컬)의 상태. 스왑은 OS 메모리 정보에서 읽는다. */
async function readVitals(baseUrl: string): Promise<Vitals> {
  const kb = (key: string, text: string) =>
    Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0) / 2 ** 20;
  const mem = readFileSync('/proc/meminfo', 'utf8'); // cfg-001-ok: GPU 테스트 하니스 전용(Linux 개발 PC)
  const swapUsedGb = kb('SwapTotal', mem) - kb('SwapFree', mem);
  const res = await fetch(`${baseUrl}/system_stats`, { signal: AbortSignal.timeout(3000) }).catch(() => undefined);
  return { up: !!res?.ok, ramFreeGb: kb('MemAvailable', mem), swapUsedGb };
}

/** 모델·캐시를 내린다(엔진 내장 /free). */
async function freeEngine(baseUrl: string): Promise<void> {
  await fetch(`${baseUrl}/free`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ unload_models: true, free_memory: true }),
  });
  await new Promise((r) => setTimeout(r, 2000)); // 해제가 끝날 틈
}

/** 스위트에 붙인다: 시작 때 기준을 재고, 매 테스트 전 점검·후 정리, 실패 한 번이면 나머지를 건너뛴다. */
export function guardGpuSuite(
  baseUrl: string,
  hooks: {
    beforeAll: (fn: () => Promise<void>) => void;
    beforeEach: (fn: (ctx: { skip: (note?: string) => void }) => Promise<void>) => void;
    afterEach: (fn: (ctx: { task: { result?: { state?: string } } }) => Promise<void>) => void;
  },
): void {
  let baseline: Vitals | undefined;
  let halted: string | undefined;
  hooks.beforeAll(async () => {
    baseline = await readVitals(baseUrl);
  });
  hooks.beforeEach(async (ctx) => {
    if (halted) return ctx.skip(`GPU-001 중단: ${halted}`);
    const why = preflight(await readVitals(baseUrl), baseline);
    if (why) {
      halted = why;
      ctx.skip(`GPU-001 중단: ${why}`);
    }
  });
  hooks.afterEach(async (ctx) => {
    if (ctx.task.result?.state === 'fail') halted = '앞 테스트 실패(같은 엔진 재시도 금지)';
    await freeEngine(baseUrl).catch(() => {});
  });
}
