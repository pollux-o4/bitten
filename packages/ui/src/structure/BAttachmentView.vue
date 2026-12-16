<script setup lang="ts">
import { type Component, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAttachAudio from './attach/BAttachAudio.vue';
import BAttachFile from './attach/BAttachFile.vue';
import BAttachImage from './attach/BAttachImage.vue';
import BAttachVideo from './attach/BAttachVideo.vue';
import type { AttachItem, AttachKind } from './post';

/** Structure: 첨부 한 개(SHARE-013 6·7). 종류별 그리기는 전략 표 한 곳에서 고른다. 못 열면 같은 자리표시. */
const STRATEGY: Readonly<Record<AttachKind, Component>> = {
  image: BAttachImage,
  video: BAttachVideo,
  audio: BAttachAudio,
  file: BAttachFile,
};
const props = defineProps<{ item: AttachItem }>();
const broken = ref(!!props.item.failed);
watch(
  () => [props.item.src, props.item.failed],
  () => {
    broken.value = !!props.item.failed;
  },
);
</script>
<template>
  <div v-if="broken || (!item.src && item.kind !== 'file')" class="dead" :class="item.kind" role="img" :aria-label="t('feed.attach.cannotPlay')">
    <BIcon name="alert" :size="20" /><span>{{ t('feed.attach.cannotPlay') }}</span>
  </div>
  <component :is="STRATEGY[item.kind]" v-else :item="item" @failed="broken = true" />
</template>
<style scoped>
.dead{width:100%;height:100%;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--ink-muted);font-size:var(--fs-footnote);background:var(--media-bg)}
.dead.audio,.dead.file{flex-direction:row;border-radius:var(--r-tile);background:var(--tile)}
</style>
