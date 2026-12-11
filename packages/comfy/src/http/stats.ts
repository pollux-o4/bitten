// HOST-001·004: 엔진 상태와 인스턴스 지문.
import { type EngineHealth, toGB } from '@bitten/domain';
import type { ComfyClient } from './client.ts';
import type { QueueResponse } from './jobs.ts';

interface SystemStatsResponse {
  readonly system?: {
    readonly os?: string;
    readonly ram_total?: number;
    readonly comfyui_version?: string;
    readonly argv?: readonly string[];
  };
  readonly devices?: ReadonlyArray<{
    readonly name?: string;
    readonly index?: number;
    readonly vram_total?: number;
    readonly vram_free?: number;
  }>;
}

/**
 * HOST-004: 인스턴스 지문. 프로세스가 살아 있는 동안 변하지 않는 값만 쓴다(여유 메모리·대기열 제외).
 * 실행 인자(포트 포함)가 들어가므로 같은 PC의 다른 ComfyUI끼리는 갈린다.
 */
export function instanceOf(stats: SystemStatsResponse): string | undefined {
  const s = stats.system;
  if (!s?.argv) return undefined;
  const devices = (stats.devices ?? []).map((d) => [d.name, d.index, d.vram_total]);
  return JSON.stringify([s.os, s.ram_total, s.comfyui_version, s.argv, devices]);
}

export async function readHealth(client: ComfyClient): Promise<EngineHealth> {
  try {
    const stats = await client.json<SystemStatsResponse>('/system_stats', AbortSignal.timeout(2000));
    const queue = await client.json<QueueResponse>('/queue', AbortSignal.timeout(2000));
    const count = (queue.queue_running?.length ?? 0) + (queue.queue_pending?.length ?? 0);
    const dev = stats.devices?.[0];
    const device = dev?.name;
    const vram =
      dev?.vram_total && dev.vram_free !== undefined
        ? { used: toGB(dev.vram_total - dev.vram_free), total: toGB(dev.vram_total) }
        : undefined;
    const instance = instanceOf(stats);
    return {
      state: 'up',
      ...(device ? { device } : {}),
      queue: count,
      ...(vram ? { vram } : {}),
      ...(instance ? { instance } : {}),
    };
  } catch {
    return { state: 'down', queue: 0 };
  }
}
