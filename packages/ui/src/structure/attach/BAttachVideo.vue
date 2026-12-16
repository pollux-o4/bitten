<script setup lang="ts">
import { ref } from 'vue';
import BPressButton from '../../control/BPressButton.vue';
import { t } from '../../copy';
import BIcon from '../../icons/BIcon.vue';
import type { AttachItem } from '../post';

/** AttachmentView 전략: 영상. 소리 없이 반복 미리보기, 누르면 소리 켜고 처음부터 조작 막대와 함께 재생. 못 열면 failed를 올린다. */
defineProps<{ item: AttachItem }>();
const emit = defineEmits<{ failed: [] }>();
const el = ref<HTMLVideoElement>();
const live = ref(false);
const play = () => {
  const v = el.value;
  if (!v) return;
  live.value = true;
  v.muted = false;
  v.currentTime = 0;
  void v.play().catch(() => undefined);
};
</script>
<template>
  <div class="vid">
    <video ref="el" :src="item.src" :poster="item.poster" :muted="!live" :loop="!live" :controls="live" autoplay playsinline preload="metadata" @error="emit('failed')" />
    <BPressButton v-if="!live" variant="media" shape="round" class="go" :label="t('feed.attach.play')" @click="play"><BIcon name="film" /></BPressButton>
  </div>
</template>
<style scoped>
.vid{position:relative;width:100%;height:100%}
video{width:100%;height:100%;object-fit:cover;display:block;background:var(--media-bg)}
.go{position:absolute;right:10px;bottom:10px}
</style>
