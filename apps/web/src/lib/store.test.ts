import { beforeEach, describe, expect, it, vi } from 'vitest';

// 가짜 api: health 응답을 테스트가 직접 풀어 준다.
const pendingHealth: Array<(v: unknown) => void> = [];
/** 가짜 서버의 파일 목록. */
let serverFiles: string[] = [];
vi.mock('./api', () => ({
  api: {
    health: () => new Promise((resolve) => pendingHealth.push(resolve)),
    jobs: async () => [],
    assets: async () => [],
    models: async () => [],
    workflows: async () => serverFiles.map((id) => ({ id })),
    customs: async () => [],
    workflow: async (id: string) => ({ id, name: 'a', path: 'a.json' }),
    patchWorkflow: async () => {
      serverFiles = ['e:b/a.json'];
      return { id: 'e:b/a.json', name: 'a', path: 'b/a.json' };
    },
    removeWorkflow: async (id: string) => {
      if (id === 'gone') throw new Error('gone');
    },
    patch: async () => {
      throw new Error('patch failed');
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

describe('WF-002 파일 동작', () => {
  it('wf_002_files_성공하든_실패하든_목록을_맞추고_사라진_상세를_버린다', async () => {
    const { useBitten } = await import('./store');
    const b = useBitten();
    serverFiles = ['e:a.json'];
    await b.detail('e:a.json');
    expect(await b.patchWorkflow('e:a.json', { folder: 'b' })).toMatchObject({ ok: true, value: { id: 'e:b/a.json' } });
    expect([...b.details.keys()]).toEqual(['e:b/a.json']);

    b.state.error = '';
    serverFiles = [];
    expect(await b.removeWorkflow('gone')).toEqual({ ok: false, error: 'gone' });
    expect(b.state.workflows).toEqual([]); // ComfyUI에서 사라진 파일이 유령으로 남지 않는다
    expect(b.details.size).toBe(0);
    expect(b.state.error).toBe(''); // 다른 화면의 오류 자리를 더럽히지 않는다
  });
});

describe('ASSET 상태', () => {
  it('vault_is_cleared_when_host_changes', async () => {
    const { useBitten } = await import('./store');
    const b = useBitten();
    b.state.vault = [{ id: 'secret' } as never];
    void b.selectHost('other');
    expect(b.state.vault).toEqual([]); // 이전 host의 비밀 사진이 새 host 화면에 남지 않는다
    expect(b.state.libraryLoaded).toBe(false);
  });

  it('gal_favorite_rolls_back_when_request_fails', async () => {
    const { useBitten } = await import('./store');
    const b = useBitten();
    b.state.assets = [{ id: 'a', favorite: false } as never];
    await b.setFavorite(['a'], true);
    expect(b.state.assets[0]?.favorite).toBe(false);
    expect(b.state.error).toBe('patch failed');
  });
});
