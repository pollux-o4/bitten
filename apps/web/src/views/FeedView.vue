<script setup lang="ts">
import { BCircleRow, BEmpty, BFeedPost, BPressButton, t } from '@bitten/ui';
import { computed, reactive } from 'vue';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';

/**
 * SHARE-006 피드: 서클이 올린 그림을 한 장씩 크게 보는 세로 피드(갤러리 격자와 따로).
 * 목록·상태 갈래는 usePhotoList(UI-012), 그리기는 ui 부품(BCircleRow·BFeedPost)이 한다.
 * 하트·저장은 아직 계약이 없어 이 화면 안 상태만 바뀐다(다른 사람 하트 수는 0).
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo] }>();
const source = computed(() => sharedSource(sharedGalleryApi[props.side]));
const { phase, items, srcs, reload } = usePhotoList(source);

/** 서클 줄: 올린 사람마다 한 번, 최근 올린 순. */
const people = computed(() => {
  const seen = new Map<string, { key: string; name: string }>();
  for (const p of items.value) {
    const a = author(p);
    if (!seen.has(a.key)) seen.set(a.key, { key: a.key, name: a.label });
  }
  return [...seen.values()];
});
const marks = reactive<Record<string, { liked: boolean; saved: boolean }>>({});
const mark = (id: string) => (marks[id] ??= { liked: false, saved: false });
defineExpose({ reload });
</script>
<template>
  <div class="feed" :aria-busy="phase === 'loading'">
    <BEmpty v-if="phase === 'loading'" icon="photos">{{ t('gallery.shelf.loading') }}</BEmpty>
    <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
    <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
      <template #action><BPressButton variant="secondary" @click="reload">{{ t('share.join.retry') }}</BPressButton></template>
    </BEmpty>
    <BEmpty v-else-if="!items.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
    <template v-else>
      <BCircleRow :people="people" />
      <BFeedPost
        v-for="p in items"
        :key="p.id"
        v-model:liked="mark(p.id).liked"
        v-model:saved="mark(p.id).saved"
        :name="author(p).label"
        :badge="author(p).kind === 'host' ? t('gallery.shelf.host') : undefined"
        :when="ago(p.createdAt)"
        :src="srcs[p.id] ?? undefined"
        :alt="p.alt"
        :prompt="photoPrompt(p)"
        :removable="!!p.removable"
        @remix="emit('remix', photoPrompt(p) ?? '')"
        @remove="emit('remove', p)"
      />
    </template>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
</style>
