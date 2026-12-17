<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 게시물 반응 줄(인스타 순서). 왼쪽 하트·댓글·리믹스, 오른쪽 저장. 수는 아이콘 바로 옆(0이면 숨김).
 * 켜짐은 부모가 v-model로 갖는다. remixable=false면 리믹스를 끈다(설정값 없이 올린 그림).
 */
defineProps<{ remixable?: boolean; likes?: number; comments?: number }>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ remix: []; comment: [] }>();
</script>
<template>
  <div class="bar">
    <span class="pair">
      <BPressButton variant="plain" shape="round" :class="{ on: liked }" :label="t('feed.post.like')" :aria-pressed="liked" @click="liked = !liked">
        <BIcon name="heart" :filled="liked" />
      </BPressButton>
      <span v-if="likes" class="n">{{ likes }}</span>
    </span>
    <span class="pair">
      <BPressButton variant="plain" shape="round" :label="t('feed.post.comment')" @click="emit('comment')"><BIcon name="comment" /></BPressButton>
      <span v-if="comments" class="n">{{ comments }}</span>
    </span>
    <BPressButton variant="plain" shape="round" :label="t('feed.post.remix')" :disabled="!remixable" @click="emit('remix')"><BIcon name="repost" /></BPressButton>
    <span class="grow" />
    <BPressButton variant="plain" shape="round" :class="{ kept: saved }" :label="t('feed.post.save')" :aria-pressed="saved" @click="saved = !saved">
      <BIcon name="bookmark" :filled="saved" />
    </BPressButton>
  </div>
</template>
<style scoped>
.bar{display:flex;align-items:center;gap:0}
.pair{display:inline-flex;align-items:center}
.n{margin:0 6px 0 -4px;font-weight:600;font-size:var(--fs-caption);font-variant-numeric:tabular-nums}
.grow{flex:1}
.on{color:var(--danger)}
.on :deep(.b-icon){animation:beat var(--dur-base) var(--ease-out)}
.kept{color:var(--ink)}
@keyframes beat{40%{transform:scale(1.25)}}
@media (prefers-reduced-motion:reduce){.on :deep(.b-icon){animation:none}}
</style>
