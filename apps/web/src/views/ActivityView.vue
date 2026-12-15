<script setup lang="ts">
import { BEmpty, BIcon, BPressButton, BThreadList, t } from '@bitten/ui';

/**
 * SHARE-012 활동: 남이 내 그림에 남긴 좋아요·댓글(최신 순). 데이터는 FeedView(useActivity)가 쥐고 여기는 그리기만.
 * 줄을 누르면 그 그림, 아바타·이름은 BThreadList가 그린다(대화 목록과 같은 줄).
 */
defineProps<{
  rows: readonly {
    key: string;
    name: string;
    src?: string | undefined;
    last: string;
    when: string;
    unread: number;
    thumb?: string | undefined;
  }[];
}>();
const emit = defineEmits<{ back: []; open: [key: string] }>();
</script>
<template>
  <section class="activity" :aria-label="t('activity.list.title')">
    <nav class="top">
      <BPressButton variant="plain" shape="round" :label="t('dm.nav.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <h2 class="title">{{ t('activity.list.title') }}</h2>
    </nav>
    <BThreadList :threads="rows" @open="emit('open', $event)">
      <template #empty><BEmpty icon="heart">{{ t('activity.list.empty') }}</BEmpty></template>
    </BThreadList>
  </section>
</template>
<style scoped>
.activity{display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:4px;padding:4px 8px}
.title{margin:0;font-weight:650;font-size:var(--fs-title)}
</style>
