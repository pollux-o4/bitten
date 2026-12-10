<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRouteItem } from '../lib/nav';
import { CATALOG_ITEM, useOfficialTemplates } from '../lib/officialTemplates';
import { useBitten } from '../lib/store';
import { noFilter } from '../lib/templateFilter';
import OfficialEntry from './OfficialEntry.vue';
import OfficialTemplates from './OfficialTemplates.vue';
import WorkflowDetail from './WorkflowDetail.vue';
import WorkflowList from './WorkflowList.vue';

/**
 * WF-002: 워크플로 탭. 원본은 엔진의 workflows/ 폴더(ComfyUI 사이드바와 같은 자리).
 * 이 화면은 목록 ↔ 상세 전환과 동기화만 맡는다. 연 워크플로는 주소(#workflow/<id>)가 원본이라
 * 새로 고침·폰의 뒤로 가기·다른 기기로 보낸 주소가 같은 자리로 온다.
 */
const emit = defineEmits<{ promoted: [customId: string] }>();
const { state, details, detail, loadLibrary } = useBitten();
/** 공식 템플릿 흐름 하나를 입구·찾기 화면이 함께 본다(탭에 있는 동안 한 번 불러온다). */
const engine = computed(() => state.health?.engines[0]?.id ?? '');
const official = useOfficialTemplates(engine, loadLibrary);
/** 찾기 조건: 템플릿을 열었다 돌아와도 남도록 탭이 들고 있다. */
const find = ref(noFilter());
const route = useRouteItem('workflow');

const notice = ref('');
/** 주소의 항목을 불러온다. 없는 워크플로(지워졌거나 다른 엔진)면 목록으로 돌아간다. */
watch(
  route.item,
  async (id) => {
    if (!id || id === CATALOG_ITEM || details.has(id)) return;
    if (!(await detail(id)) && route.item.value === id) route.close();
  },
  { immediate: true },
);
/**
 * 지금 보는 상세. 캐시에서 버려져도(이름이 바뀌거나 지워진 파일) 주소가 바뀔 때까지 쥐고 있어, 저장·삭제 도중 화면이 비지 않는다.
 */
const current = shallowRef<WorkflowDetailDto>();
watch(
  [route.item, () => details.get(route.item.value)] as const,
  ([id, d]) => {
    if (d) current.value = d;
    else if (current.value?.id !== id) current.value = undefined;
  },
  { immediate: true },
);
/** 먼저 불러온 뒤 주소를 바꾼다: 목록이 빈 화면으로 깜빡이지 않는다. */
async function show(id: string) {
  notice.value = '';
  if (id === route.item.value || !(await detail(id))) return;
  window.scrollTo({ top: 0 });
  // 상세에서 이름 바꾸기·복제면 같은 자리를 바꾸고, 목록·템플릿 찾기에서 열면 한 단계 쌓는다(뒤로 = 온 곳).
  const was = route.item.value;
  if (was && was !== CATALOG_ITEM) route.replace(id);
  else route.open(id);
}
function removed(name: string) {
  notice.value = `'${name}'을 지웠어요.`;
  route.close();
}
/** 목록일 때만, 창에 돌아오면 ComfyUI에서 저장한 것을 다시 읽는다. */
function sync() {
  if (!route.item.value && document.visibilityState === 'visible') void loadLibrary();
}
onMounted(() => {
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', sync);
});
onUnmounted(() => {
  window.removeEventListener('focus', sync);
  document.removeEventListener('visibilitychange', sync);
});
</script>
<template>
  <!-- 화면 전환(App의 v-view)이 움직일 수 있게 뿌리는 요소 하나. -->
  <div>
    <OfficialTemplates v-if="route.item.value === CATALOG_ITEM" :official="official" :engine="engine" v-model:find="find"
      @back="route.close" @open="void show($event)" />
    <WorkflowDetail v-else-if="current" :workflow="current"
      @back="route.close" @opened="void show($event)" @removed="removed" @promoted="emit('promoted', $event)" />
    <template v-else-if="!route.item.value">
      <WorkflowList :notice="notice" @open="void show($event)" />
      <OfficialEntry :official="official" @browse="route.open(CATALOG_ITEM)" />
    </template>
  </div>
</template>
