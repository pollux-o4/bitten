// HOST-003: 모델 파일 쪽 불러오기 상태. 화면은 조건(종류·검색어·폴더·정렬)만 바꾸고, 언제 다시 부를지는 여기서 정한다.
import { MODEL_FILES_LIMIT, type ModelDirDto, type ModelFileDto, type ModelFileSort } from '@bitten/contracts';
import { onUnmounted, type Ref, ref, watch } from 'vue';
import { api } from './api';

export interface ModelFileFilter {
  readonly kind: Ref<string | undefined>;
  /** 다듬은 검색어. 바뀌면 잠시 기다렸다 부른다(입력 중 요청 폭주 방지). */
  readonly q: Ref<string>;
  readonly dir: Ref<string | undefined>;
  readonly sort: Ref<ModelFileSort>;
  /** false면 부르지 않는다(종류 목록을 보이는 중). */
  readonly active: Ref<boolean>;
}

const SEARCH_DELAY_MS = 250;

export function useModelFiles(filter: ModelFileFilter) {
  const files = ref<ModelFileDto[]>([]);
  const total = ref(0);
  /** 폴더 필터 전 결과의 하위 폴더별 합. */
  const dirs = ref<ModelDirDto[]>([]);
  const loading = ref(false);
  const failed = ref(false);

  /** 늦게 온 응답이 새 조건의 결과를 덮지 않게 마지막 요청만 반영한다(latest-wins). */
  let ticket = 0;
  // 단계: 조건 → 요청 질의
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
  // 단계: 응답 → 상태
  function apply(page: Awaited<ReturnType<typeof api.modelFiles>>, append: boolean) {
    const { dir } = filter;
    files.value = append ? [...files.value, ...page.items] : page.items;
    total.value = page.total;
    dirs.value = page.dirs;
    // 검색으로 고른 폴더가 사라지면 전체로 돌아간다(아래 watch가 다시 부른다)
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
  // 처음부터 켜진 화면(내 파일 연결)도 첫 쪽을 부르도록 즉시 한 번 돈다.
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
