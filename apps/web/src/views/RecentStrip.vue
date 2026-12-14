<script setup lang="ts">
import { BMediaTile, t } from '@bitten/ui';

/** 홈 「최근」 줄: 정사각 썸네일 격자. 방장(에셋)·참여자(이 기기에서 푼 봉인본)가 같이 쓴다(SSoT). 그림 주소는 부르는 쪽이 준다. */
export interface RecentItem {
  id: string;
  src: string;
  placeholder?: string;
  alt: string;
  shareId?: string;
}
defineProps<{ items: readonly RecentItem[] }>();
const emit = defineEmits<{ select: [id: string] }>();
</script>
<template>
  <template v-if="items.length">
    <h2 class="section">{{ t('home.recent.title') }}</h2>
    <BMediaTile v-for="a in items" :key="a.id" :span="1" :ratio="1" :src="a.src" :alt="a.alt" v-bind="a.shareId ? { shareId: a.shareId } : {}" @select="emit('select', a.id)" />
  </template>
</template>
<style scoped>
.section{grid-column:1/-1;margin:10px 2px -4px;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight)}
</style>
