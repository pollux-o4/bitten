import { computed, type Ref, ref } from 'vue';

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

// WF-002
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
  const goTo = (depth: number) => show(inside.value.slice(0, depth));
  function enter(id: string) {
    if (!locked.value && id in names.value) show([...inside.value, id]);
  }
  function reveal(id: string) {
    if (!locked.value) show(containersOf(id, (p) => p in names.value));
  }
  return { inside, here, dir, crumbs, goTo, enter, reveal };
}
