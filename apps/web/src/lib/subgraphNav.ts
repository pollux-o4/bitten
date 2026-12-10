import { computed, type Ref, ref } from 'vue';

/**
 * 노드 경로('57:27:3')가 들어 있는 서브그래프 상자들, 바깥→안 순서('57', '57:27').
 * 지도에 있는 상자만 센다. 시간 O(깊이²) — 깊이는 8 이하.
 */
export function containersOf(id: string, isBox: (path: string) => boolean): string[] {
  const parts = id.split(':');
  const out: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    const path = parts.slice(0, i).join(':');
    if (isBox(path)) out.push(path);
  }
  return out;
}

export type PushDir = 'v-push-fwd' | 'v-push-back';

/**
 * WF-002 서브그래프 탐색: 바깥은 상자(인터페이스), 들어가면 안쪽 노드 + 경계 입력·출력.
 * 상태는 들어간 상자 경로 목록 하나(inside)뿐, 나머지는 거기서 나온다. 들어가는 쪽은 앞으로, 나오는 쪽은 뒤로 민다(v-push).
 * locked가 참이면(배치 편집 중) 최상위에 머문다.
 */
export function useSubgraphNav(names: Ref<Readonly<Record<string, { name: string }>>>, locked: Ref<boolean>) {
  const inside = ref<string[]>([]);
  const dir = ref<PushDir>('v-push-fwd');
  const here = computed(() => inside.value.at(-1) ?? '');
  const crumbs = computed(() => inside.value.map((path) => ({ path, name: names.value[path]?.name ?? path })));

  function show(next: string[]) {
    if (next.join('|') === inside.value.join('|')) return;
    dir.value = next.length >= inside.value.length ? 'v-push-fwd' : 'v-push-back';
    inside.value = next;
  }
  /** 바깥으로 depth 층까지(0 = 최상위). */
  const goTo = (depth: number) => show(inside.value.slice(0, depth));
  /** 상자 안으로 한 층. */
  function enter(id: string) {
    if (!locked.value && id in names.value) show([...inside.value, id]);
  }
  /** 고른 노드가 보이는 층으로(값 목록에서 안쪽 노드를 고르면 그 상자까지 들어간다). */
  function reveal(id: string) {
    if (!locked.value) show(containersOf(id, (p) => p in names.value));
  }
  return { inside, here, dir, crumbs, goTo, enter, reveal };
}
