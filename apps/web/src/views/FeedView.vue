<script setup lang="ts">
import { BCircleRow, BEmpty, BFeedPost, BModalSheet, BPostDetail, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { circlePeople, memoryReactions } from '../lib/feed';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';

/**
 * SHARE-006 피드: 서클이 올린 그림을 한 장씩 크게 보는 세로 피드(갤러리 격자와 따로).
 * 목록·상태 갈래는 usePhotoList(UI-012), 서클·반응 규칙은 lib/feed, 그리기는 ui 부품이 한다.
 * 반응은 아직 계약이 없어 이 기기 메모리(memoryReactions)에만 남는다(다른 사람 수는 0).
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo] }>();
const source = computed(() => sharedSource(sharedGalleryApi[props.side]));
const { phase, items, srcs, reload } = usePhotoList(source);
const people = computed(() => circlePeople(items.value));
const react = memoryReactions();
const me = t('gallery.shared.me');

const openId = ref<string>();
const opened = computed(() => items.value.find((p) => p.id === openId.value));
const comments = computed(() =>
  opened.value ? react.of(opened.value.id).comments.map((c) => ({ ...c, when: ago(c.at) })) : [],
);
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
defineExpose({ reload, items });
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
        v-model:liked="react.of(p.id).liked"
        v-model:saved="react.of(p.id).saved"
        :name="author(p).label"
        :when="ago(p.createdAt)"
        :src="srcs[p.id] ?? undefined"
        :alt="p.alt"
        :caption="photoPrompt(p)"
        :comments="react.of(p.id).comments.length"
        @remix="emit('remix', photoPrompt(p) ?? '')"
        @open="openId = p.id"
      />
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="opened" wide :title="t('feed.post.comment')" :close-label="t('viewer.close.label')" @close="openId = undefined">
        <BPostDetail
          v-model:liked="react.of(opened.id).liked"
          v-model:saved="react.of(opened.id).saved"
          :name="author(opened).label"
          :when="ago(opened.createdAt)"
          :src="srcs[opened.id] ?? undefined"
          :alt="opened.alt"
          :caption="photoPrompt(opened)"
          :comments="comments"
          :removable="!!opened.removable"
          @remix="emit('remix', photoPrompt(opened) ?? '')"
          @remove="remove(opened)"
          @comment="react.comment(opened.id, me, $event)"
        />
      </BModalSheet>
    </Transition>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
</style>
