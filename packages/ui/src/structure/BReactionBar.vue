<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 게시물 아래 반응 줄. 왼쪽 하트·리믹스, 오른쪽 저장. 켜짐은 부모가 v-model로 갖는다.
 * remixable=false면 리믹스를 끈다(설정값 없이 올린 그림).
 */
defineProps<{ remixable?: boolean }>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ remix: [] }>();
</script>
<template>
  <div class="bar">
    <BPressButton variant="plain" shape="round" class="like" :class="{ on: liked }" :label="t('feed.post.like')" :aria-pressed="liked" @click="liked = !liked">
      <BIcon name="heart" :filled="liked" />
    </BPressButton>
    <BPressButton variant="plain" shape="round" :label="t('feed.post.remix')" :disabled="!remixable" @click="emit('remix')">
      <BIcon name="sparkles" />
    </BPressButton>
    <slot />
    <span class="grow" />
    <BPressButton variant="plain" shape="round" :class="{ kept: saved }" :label="t('feed.post.save')" :aria-pressed="saved" @click="saved = !saved">
      <BIcon name="star" :filled="saved" />
    </BPressButton>
  </div>
</template>
<style scoped>
.bar{display:flex;align-items:center;gap:2px}
.grow{flex:1}
.on{color:var(--danger)}
.on :deep(.b-icon){animation:beat var(--dur-base) var(--spring)}
.kept{color:var(--tint-ink)}
@keyframes beat{40%{transform:scale(1.3)}}
@media (prefers-reduced-motion:reduce){.on :deep(.b-icon){animation:none}}
</style>
