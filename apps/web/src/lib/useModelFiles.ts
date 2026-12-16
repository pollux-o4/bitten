// HOST-003
import { MODEL_FILES_LIMIT, type ModelDirDto, type ModelFileDto, type ModelFileSort } from '@bitten/contracts';
import { onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';

export interface ModelFileFilter {
  readonly kind: Ref<string | undefined>;
  readonly q: Ref<string>;
  readonly dir: Ref<string | undefined>;
  readonly sort: Ref<ModelFileSort>;
  readonly active: Ref<boolean>;
}

const SEARCH_DELAY_MS = 250;

export function useModelFiles(filter: ModelFileFilter) {
  const files = ref<ModelFileDto[]>([]);
  const total = ref(0);
  const dirs = ref<ModelDirDto[]>([]);
  const loading = ref(false);
  const failed = ref(false);

  /** 늦게 온 응답이 새 조건을 덮지 않게 마지막 요청만 반영한다(latest-wins). */
  let ticket = 0;
  function query(append: boolean) {
    const { kind, q, dir, sort } = filter;
    return {
      ...(kind.value ? { kind: kind.value } : {}),
      q: q.value,
      ...(dir.value ? { dir: dir.value } : {}),
      sort: sort.value,
      offset: append ? files.value.length : 0,
      limit: MODEL_FILES_LIMIT.default,
    };
  }
  function apply(page: Awaited<ReturnType<typeof api.modelFiles>>, append: boolean) {
    const { dir } = filter;
    files.value = append ? [...files.value, ...page.items] : page.items;
    total.value = page.total;
    dirs.value = page.dirs;
    // 검색으로 고른 폴더가 사라지면 전체로 돌아간다.
    if (dir.value && !page.dirs.some((d) => d.dir === dir.value)) dir.value = undefined;
  }
  async function load(append = false) {
    const my = ++ticket;
    loading.value = true;
    failed.value = false;
    try {
      const page = await api.modelFiles(query(append));
      if (my === ticket) apply(page, append);
    } catch {
      if (my === ticket) failed.value = true;
    } finally {
      if (my === ticket) loading.value = false;
    }
  }

  function clear() {
    ticket++;
    files.value = [];
    dirs.value = [];
    total.value = 0;
    loading.value = false;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(filter.q, () => {
    clearTimeout(timer);
    if (filter.active.value) timer = setTimeout(() => void load(), SEARCH_DELAY_MS);
  });
  watch(
    [filter.kind, filter.dir, filter.sort, filter.active],
    () => {
      clearTimeout(timer);
      if (filter.active.value) void load();
      else clear();
    },
    { immediate: true },
  );
  onUnmounted(() => clearTimeout(timer));

  return { files, total, dirs, loading, failed, reload: () => load(), more: () => load(true) };
}
