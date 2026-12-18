<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BLoader, t } from '@bitten/ui';
import { computed, ref, shallowRef, watch } from 'vue';
import { useReturn } from '../lib/comfySync';
import { useRouteItem } from '../lib/nav';
import { CATALOG_ITEM, useOfficialTemplates } from '../lib/officialTemplates';
import { runEngines } from '../lib/run-engines';
import { useBitten } from '../lib/store';
import { noFilter } from '../lib/templateFilter';
import OfficialEntry from './OfficialEntry.vue';
import OfficialTemplates from './OfficialTemplates.vue';
import WorkflowDetail from './WorkflowDetail.vue';
import WorkflowList from './WorkflowList.vue';

const emit = defineEmits<{ promoted: [customId: string]; open: [asset: string] }>();
const { state, details, detail, loadLibrary } = useBitten();
const engine = computed(() => runEngines(state.health?.engines ?? [])[0]?.id ?? '');
const official = useOfficialTemplates(engine, loadLibrary);
const find = ref(noFilter());
const route = useRouteItem('workflow');

watch(
  route.item,
  async (id) => {
    if (!id || id === CATALOG_ITEM || details.has(id)) return;
    if (!(await detail(id)) && route.item.value === id) route.close();
  },
  { immediate: true },
);
// 캐시에서 버려져도 주소가 바뀔 때까지 쥐고 있어 화면 비움 방지
const current = shallowRef<WorkflowDetailDto>();
watch(
  [route.item, () => details.get(route.item.value)] as const,
  ([id, d]) => {
    if (d) current.value = d;
    else if (current.value?.id !== id) current.value = undefined;
  },
  { immediate: true },
);
// 받기를 기다리지 않고 바로 들어간다: 캐시가 없으면 상세 자리에서 BLoader가 기다림을 보여 준다(위 watch가 받고, 실패면 닫음).
function show(id: string) {
  if (id === route.item.value) return;
  const was = route.item.value;
  if (was && was !== CATALOG_ITEM) {
    route.replace(id);
    window.scrollTo({ top: 0 });
  } else route.open(id);
}
const PLACES = ['list', 'catalog', 'item'] as const;
const place = computed(() => (!route.item.value ? 'list' : route.item.value === CATALOG_ITEM ? 'catalog' : 'item'));
const dir = ref<'v-push-fwd' | 'v-push-back'>('v-push-fwd');
let listTop = 0;
watch(place, (to, from) => {
  dir.value = PLACES.indexOf(to) > PLACES.indexOf(from) ? 'v-push-fwd' : 'v-push-back';
  if (from === 'list') listTop = window.scrollY;
});
const settleScroll = () => window.scrollTo({ top: place.value === 'list' ? listTop : 0, behavior: 'instant' });
useReturn(() => {
  if (!route.item.value) void loadLibrary();
});
</script>
<template>
  <div>
    <Transition :name="dir" mode="out-in" @enter="settleScroll">
      <!-- 뼈대부터 셸 폭 제한을 풀어 다 불러온 뒤 밀림 방지 -->
      <div :key="place" :data-full-bleed="place === 'item' ? '' : undefined">
        <OfficialTemplates v-if="place === 'catalog'" :official="official" :engine="engine" v-model:find="find"
          @back="route.close" @open="show($event)" />
        <template v-else-if="place === 'item'">
          <!-- 캐시 없이 들어옴: 마크를 베어 먹으며 기다리다 상세가 떠오른다 -->
          <Transition name="v-view" mode="out-in">
            <WorkflowDetail v-if="current" :workflow="current"
              @back="route.close" @opened="show($event)" @removed="route.close" @promoted="emit('promoted', $event)" @open="emit('open', $event)" />
            <BLoader v-else :label="t('workflow.list.loading')" />
          </Transition>
        </template>
        <template v-else>
          <WorkflowList @open="show($event)" />
          <OfficialEntry :official="official" @browse="route.open(CATALOG_ITEM)" />
        </template>
      </div>
    </Transition>
  </div>
</template>
