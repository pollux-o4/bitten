<script setup lang="ts">
import { BError } from '@bitten/ui';
import { computed, ref } from 'vue';
import type { Photo } from '../lib/photo-source';
import { type SharedGalleryApi, sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import FeedView from './FeedView.vue';

/**
 * SHARE-006 공용 갤러리(방장·참여자 공통) = 피드 하나. 머리·막대는 FeedView, 내가 올린 것은 내 프로필(SHARE-009).
 * 여기는 내리기와 다시 불러오기만 쥔다. 올리기 카드는 부르는 쪽이 #lead에 둔다(그림을 푸는 방법이 방장·참여자마다 다르다).
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ compose: []; exit: [] }>();
const api = computed<SharedGalleryApi>(() => sharedGalleryApi[props.side]);
const feed = ref<InstanceType<typeof FeedView>>();
const { error, run } = useTask();
const remove = (p: Photo) =>
  run(async () => {
    await api.value.remove(p.id);
    await feed.value?.reload();
  });
defineExpose({ reload: () => feed.value?.reload() });
</script>
<template>
  <div class="shared">
    <slot name="lead" />
    <BError :text="error" />
    <FeedView ref="feed" :side="side" @remove="remove" @compose="emit('compose')" @exit="emit('exit')" />
  </div>
</template>
<style scoped>
.shared{display:flex;flex-direction:column;gap:var(--gap-tile);width:100%;min-width:0}
</style>
