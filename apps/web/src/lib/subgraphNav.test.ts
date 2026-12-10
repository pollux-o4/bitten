import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { containersOf, useSubgraphNav } from './subgraphNav';

describe('wf_002 서브그래프 탐색', () => {
  it('wf_002_subgraph_path: 노드 경로가 든 상자를 바깥→안으로', () => {
    const boxes = new Set(['57', '57:27']);
    expect(containersOf('57:27:3', (p) => boxes.has(p))).toEqual(['57', '57:27']);
    expect(containersOf('9', (p) => boxes.has(p))).toEqual([]);
  });
  it('wf_002_subgraph_nav: 들어가면 앞으로, 나오면 뒤로, 편집 중엔 최상위', () => {
    const locked = ref(false);
    const nav = useSubgraphNav(ref({ '57': { name: 'T2I' }, '57:27': { name: 'Inner' } }), locked);
    nav.enter('57');
    expect([nav.here.value, nav.dir.value]).toEqual(['57', 'v-push-fwd']);
    nav.reveal('57:27:3');
    expect(nav.crumbs.value.map((c) => c.name)).toEqual(['T2I', 'Inner']);
    nav.goTo(0);
    expect([nav.here.value, nav.dir.value]).toEqual(['', 'v-push-back']);
    locked.value = true;
    nav.enter('57');
    expect(nav.here.value).toBe('');
  });
});
