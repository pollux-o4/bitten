<script setup lang="ts">
import { BSegmented, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { type Photo, sharedSource, shelfSummary } from '../lib/photo-source';
import { type SharedGalleryApi, sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import FeedView from './FeedView.vue';
import PhotoShelf from './PhotoShelf.vue';
import SharedPost from './SharedPost.vue';

/**
 * SHARE-006 공용 갤러리 보기·내리기(방장·참여자 공통). 방 사람들이 올린 그림을 한 피드로 본다.
 * 머리: 몇 장·몇 명 + 「모두 / 내가 올린」. 올리기 진입은 피드 「+」(compose), 「내가 올린」 격자에서는 #action. 올리기 카드는 부르는 쪽이 #lead에 둔다.
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
/** SHARE-012 화면: 피드 머리 「+」. 올리기 흐름은 부르는 쪽(방장·참여자)이 다르다. */
const emit = defineEmits<{ compose: []; exit: [] }>();
const api = computed<SharedGalleryApi>(() => sharedGalleryApi[props.side]);
const only = ref<'all' | 'mine'>('all');
const views = computed(() => [
  { value: 'all' as const, label: t('gallery.shared.all') },
  { value: 'mine' as const, label: t('gallery.shared.mine') },
]);
const source = computed(() => sharedSource(api.value, only.value === 'mine' ? 'mine' : undefined));
const shelf = ref<InstanceType<typeof PhotoShelf>>();
// 카나리: 「모두」는 세로 피드(FeedView), 「내가 올린」은 격자로 둔다.
const feed = ref<InstanceType<typeof FeedView>>();
const list = computed(() => (only.value === 'all' ? feed.value : shelf.value));
const summary = computed(() => shelfSummary(list.value?.items ?? []));
const open = ref<Photo>();
const { busy, error, run } = useTask();
const remove = (p: Photo) =>
  run(async () => {
    await api.value.remove(p.id);
    open.value = undefined;
    await list.value?.reload();
  });
defineExpose({ reload: () => list.value?.reload() });
</script>
<template>
  <div class="shared">
    <div class="bar">
      <p class="b-meta sum" aria-live="polite">{{ summary.count ? t('gallery.shared.summary', summary) : '' }}</p>
      <BSegmented v-model="only" look="ink" class="seg" :label="t('gallery.filter.label')" :options="views" />
      <div v-if="only === 'mine'" class="end"><slot name="action" /></div>
    </div>
    <slot name="lead" />
    <SharedPost v-if="open" :photo="open" :src="api.fileUrl(open.id)" :busy="busy" :error="error" @back="open = undefined" @remove="open && remove(open)" />
    <FeedView v-if="only === 'all'" ref="feed" :side="side" @remove="remove" @compose="emit('compose')" @exit="emit('exit')" />
    <PhotoShelf v-else ref="shelf" :source="source" icon="photos" :empty="only === 'mine' ? t('gallery.shared.emptyMine') : t('gallery.shared.empty')" @select="(p) => (open = p)" />
  </div>
</template>
<style scoped>
.shared{display:flex;flex-direction:column;gap:var(--gap-tile);container-type:inline-size;width:100%}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}
.sum{margin:0;min-width:8em;font-variant-numeric:tabular-nums}
.seg{min-width:220px;max-width:300px}
.end{margin-left:auto;display:flex;gap:8px}
@container (max-width:520px){.seg{order:3;flex-basis:100%;max-width:none}}
</style>
