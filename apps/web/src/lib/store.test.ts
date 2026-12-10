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
    workflow: async (id: string) => ({ id, name: 'a', path: 'a.json' }),
    patchWorkflow: async () => ({ id: 'e:b/a.json', name: 'a', path: 'b/a.json' }),
    removeWorkflow: async (id: string) => {
      if (id === 'gone') throw new Error('gone');
    },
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

describe('WF-002 파일 관리 뒤 상세 유지', () => {
  // 옛 상세를 먼저 지우면 열린 화면이 언마운트되어 결과(opened/removed)를 알리지 못하고 빈 화면이 된다.
  it('wf_002_rename_and_remove_keep_old_detail_until_view_forgets', async () => {
    const { useBitten } = await import('./store');
    const b = useBitten();
    await b.detail('e:a.json');
    await b.patchWorkflow('e:a.json', { folder: 'b' });
    expect(b.details.has('e:a.json')).toBe(true);
    expect(b.details.has('e:b/a.json')).toBe(true);
    await b.removeWorkflow('e:b/a.json');
    expect(b.details.has('e:b/a.json')).toBe(true);
    b.state.workflows = [{ id: 'gone' } as never];
    expect(await b.removeWorkflow('gone')).toBeUndefined();
    expect(b.state.workflows).toEqual([]); // 실패하면 목록을 다시 받아 유령을 없앤다
    b.forgetWorkflow('e:b/a.json');
    expect(b.details.has('e:b/a.json')).toBe(false);
  });
});
