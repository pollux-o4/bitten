import { beforeEach, describe, expect, it, vi } from 'vitest';

// 가짜 api: health 응답을 테스트가 직접 풀어 준다.
const pendingHealth: Array<(v: unknown) => void> = [];
vi.mock('./api', () => ({
  api: {
    health: () => new Promise((resolve) => pendingHealth.push(resolve)),
    jobs: async () => [],
    assets: async () => [],
    models: async () => [],
    workflows: async () => [],
    customs: async () => [],
    eventsUrl: () => '',
  },
}));
vi.mock('./hosts', () => ({
  getPrimaryEngine: () => 'auto',
  setPrimaryEngine: () => undefined,
  setActiveHostId: () => undefined,
}));

const health = (label: string) => ({ ok: true, engines: [{ id: label, label, state: 'up', queue: 0 }] });

describe('HOST-004 상태 경합', () => {
  beforeEach(() => {
    pendingHealth.length = 0;
  });

  it('host_switch_discards_stale_refresh', async () => {
    const { useBitten } = await import('./store');
    const b = useBitten();
    const first = b.selectHost('a'); // host A 응답이 늦게 온다
    const second = b.selectHost('b');
    expect(pendingHealth).toHaveLength(2);
    pendingHealth[1]?.(health('B'));
    await second;
    pendingHealth[0]?.(health('A')); // 늦게 도착한 이전 host 응답
    await first;
    expect(b.state.health?.engines[0]?.label).toBe('B');
  });
});
