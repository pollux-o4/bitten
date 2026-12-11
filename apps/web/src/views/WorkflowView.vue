<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BSkeleton, t } from '@bitten/ui';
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
  if (id === route.item.value || !(await detail(id))) return;
  // 상세에서 이름 바꾸기·복제면 같은 자리를 바꾸고, 목록·템플릿 찾기에서 열면 한 단계 쌓는다(뒤로 = 온 곳).
  const was = route.item.value;
  if (was && was !== CATALOG_ITEM) {
    route.replace(id);
    window.scrollTo({ top: 0 });
  } else route.open(id);
}
/**
 * 화면 자리(얕은 순). 깊이 들어가면 오른쪽에서, 나오면 왼쪽에서 밀려 온다. 같은 자리에서 파일만 바뀌면 움직이지 않는다.
 * 목록으로 돌아오면 보던 자리까지 되돌려, 방금 본 파일이 그대로 보인다.
 */
const PLACES = ['list', 'catalog', 'item'] as const;
const place = computed(() => (!route.item.value ? 'list' : route.item.value === CATALOG_ITEM ? 'catalog' : 'item'));
const dir = ref<'v-push-fwd' | 'v-push-back'>('v-push-fwd');
let listTop = 0;
watch(place, (to, from) => {
  dir.value = PLACES.indexOf(to) > PLACES.indexOf(from) ? 'v-push-fwd' : 'v-push-back';
  if (from === 'list') listTop = window.scrollY;
});
const settleScroll = () => window.scrollTo({ top: place.value === 'list' ? listTop : 0, behavior: 'instant' });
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
    <Transition :name="dir" mode="out-in" @enter="settleScroll">
      <!-- 상세 자리는 캔버스 화면: 불러오는 동안(뼈대)부터 셸 폭 제한·아래 여백을 풀어, 다 불러온 뒤 화면이 밀리지 않게 한다(App.vue). -->
      <div :key="place" :data-full-bleed="place === 'item' ? '' : undefined">
        <OfficialTemplates v-if="place === 'catalog'" :official="official" :engine="engine" v-model:find="find"
          @back="route.close" @open="void show($event)" />
        <template v-else-if="place === 'item'">
          <WorkflowDetail v-if="current" :workflow="current"
            @back="route.close" @opened="void show($event)" @removed="route.close" @promoted="emit('promoted', $event)" />
          <BSkeleton v-else :label="t('workflow.list.loading')" />
        </template>
        <template v-else>
          <WorkflowList @open="void show($event)" />
          <OfficialEntry :official="official" @browse="route.open(CATALOG_ITEM)" />
        </template>
      </div>
    </Transition>
  </div>
</template>
