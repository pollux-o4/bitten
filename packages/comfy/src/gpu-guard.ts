// GPU-001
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

async function readVitals(baseUrl: string): Promise<Vitals> {
  const kb = (key: string, text: string) =>
    Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0) / 2 ** 20;
  const mem = readFileSync('/proc/meminfo', 'utf8'); // cfg-001-ok: GPU 테스트 하니스 전용(Linux 개발 PC)
  const swapUsedGb = kb('SwapTotal', mem) - kb('SwapFree', mem);
  const res = await fetch(`${baseUrl}/system_stats`, { signal: AbortSignal.timeout(3000) }).catch(() => undefined);
  return { up: !!res?.ok, ramFreeGb: kb('MemAvailable', mem), swapUsedGb };
}

async function freeEngine(baseUrl: string): Promise<void> {
  await fetch(`${baseUrl}/free`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ unload_models: true, free_memory: true }),
  });
  await new Promise((r) => setTimeout(r, 2000)); // 해제가 끝날 틈
}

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
