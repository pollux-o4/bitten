// 상태·저장 공간·작업 목록 라우트.

import type { HealthDto } from '@bitten/contracts';
import { API } from '@bitten/contracts';
import { toGB } from '@bitten/domain';
import { type Route, route } from '../http/route.ts';
import { TASK_LIST } from '../jobs/catalog.ts';
import { summarize } from '../model-catalog.ts';
import { getSpace } from '../space.ts';

export const systemRoutes: Route[] = [
  route('GET', API.health, async ({ deps }) => {
    const engines = await Promise.all(
      deps.engines.list().map(async (e) => {
        try {
          const { instance: _instance, ...h } = await e.health(); // 지문은 host 내부 판정용
          return { id: e.id, label: e.label, ...h };
        } catch {
          return { id: e.id, label: e.label, state: 'down' as const, queue: 0 };
        }
      }),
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
  route('GET', API.tasks, async ({ deps }) => {
    const lists = await Promise.all(deps.engines.list().map((e) => e.tasks().catch(() => [] as readonly string[])));
    const ids = new Set(lists.flat());
    return { json: TASK_LIST.filter((t) => ids.has(t.id)) };
  }),
];
