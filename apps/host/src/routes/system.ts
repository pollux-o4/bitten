// 상태·저장 공간·작업 목록 라우트.

import type { EngineDto, HealthDto } from '@bitten/contracts';
import { API } from '@bitten/contracts';
import { toGB } from '@bitten/domain';
import type { EngineSource } from '../engine-registry.ts';
import { type Route, route } from '../http/route.ts';
import { enginesFor } from '../jobs/view.ts';
import { summarize } from '../model-catalog.ts';
import { getSpace } from '../space.ts';

/** HOST-001: 엔진마다 상태·대기열·VRAM. 주소·경로는 담지 않아 참여자 경로(memberEngines)도 그대로 쓴다. */
export const engineStatuses = (engines: EngineSource): Promise<EngineDto[]> =>
  Promise.all(
    engines.list().map(async (e) => {
      try {
        const { instance: _instance, ...h } = await e.health(); // 지문은 host 내부 판정용
        return { id: e.id, label: e.label, ...h };
      } catch {
        return { id: e.id, label: e.label, state: 'down' as const, queue: 0 };
      }
    }),
  );

export const systemRoutes: Route[] = [
  route('GET', API.health, async ({ deps }) => {
    const engines = enginesFor(
      await engineStatuses(deps.engines),
      deps.store.listJobs(),
      deps.store.shareMembers.list(),
      {
        kind: 'owner',
      },
    );
    const { total, free } = deps.memory();
    const ram = { used: toGB(total - free), total: toGB(total) };
    const body: HealthDto = { ok: engines.some((e) => e.state === 'up'), engines, ram };
    return { json: body };
  }),

  // HOST-003: 같은 스냅숏에서 요약 → 종류별 합 → 파일 쪽으로 내려간다(top-down).
  route('GET', API.storage, async ({ catalog }) => ({ json: summarize(await catalog()) })),
  route('GET', API.space, async ({ deps, catalog }) => ({
    json: await getSpace({
      probe: deps.spaceProbe,
      store: deps.store,
      catalog,
      lowThresholdBytes: deps.lowSpaceBytes,
    }),
  })),
  // UI-008: 설치 안내가 이 PC의 Tailscale 연결과 tailnet 주소를 묻는다.
  route('GET', API.remote, async ({ deps }) => ({ json: await deps.remote() })),
  // MCP-001 4: 안내 화면 연결 확인.
  route('GET', API.mcpStatus, ({ mcpStatus }) => ({ json: mcpStatus() })),
];
