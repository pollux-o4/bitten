import type { DiscoveredEngineDto } from '@bitten/contracts';
import { sameAddress } from './engine-identity.ts';

const DEFAULT_PORTS: readonly number[] = [8188, 8000];
const DEFAULT_TIMEOUT_MS = 1000;

// unknown 값이 일반 객체인지 확인한다.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// /system_stats 응답 JSON에서 ComfyUI 엔진 정보를 추출한다.
function parseSystemStats(url: string, data: unknown): DiscoveredEngineDto | null {
  if (!isRecord(data) || !isRecord(data.system)) {
    return null;
  }
  const version = typeof data.system.comfyui_version === 'string' ? data.system.comfyui_version : undefined;
  let device: string | undefined;
  if (Array.isArray(data.devices) && data.devices.length > 0 && isRecord(data.devices[0])) {
    if (typeof data.devices[0].name === 'string') {
      device = data.devices[0].name;
    }
  }
  return { url, device, version };
}

// 같은 PC의 기본 포트에서 실행 중인 ComfyUI 엔진을 병렬로 찾는다.
export async function discoverEngines(opts: {
  fetch: typeof fetch;
  known: readonly string[];
  ports?: readonly number[];
  timeoutMs?: number;
}): Promise<DiscoveredEngineDto[]> {
  const ports = opts.ports ?? DEFAULT_PORTS;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const results = await Promise.all(
    ports.map(async (port): Promise<DiscoveredEngineDto | null> => {
      const baseUrl = `http://127.0.0.1:${port}`;
      if (sameAddress(baseUrl, opts.known)) {
        return null;
      }
      try {
        const res = await opts.fetch(`${baseUrl}/system_stats`, {
          method: 'GET',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.status !== 200) {
          return null;
        }
        const json: unknown = await res.json();
        return parseSystemStats(baseUrl, json);
      } catch {
        // 실패·타임아웃·JSON 파싱 오류는 조용히 제외한다.
        return null;
      }
    }),
  );

  return results.filter((item): item is DiscoveredEngineDto => item !== null);
}
