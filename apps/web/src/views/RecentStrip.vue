<script setup lang="ts">
import { BEmpty, BMediaTile, BTile, t } from '@bitten/ui';

/** 홈 「최근」 줄: 정사각 썸네일 격자. 방장(에셋)·참여자(이 기기에서 푼 봉인본)가 같이 쓴다(SSoT). 그림 주소는 부르는 쪽이 준다. */
interface RecentItem {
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
  <!-- 줄은 그림 수와 무관하게 자리를 지킨다(홈 골조, homeLayout). 비면 같은 자리에 빈 상태. -->
  <h2 class="section">{{ t('home.recent.title') }}</h2>
  <BTile v-if="!items.length" :span="4" data-testid="home-recent-empty"><BEmpty icon="photos" size="row">{{ t('home.recent.none') }}</BEmpty></BTile>
  <template v-else>
    <BMediaTile v-for="a in items" :key="a.id" :span="1" :ratio="1" :src="a.src" :alt="a.alt" v-bind="a.shareId ? { shareId: a.shareId } : {}" @select="emit('select', a.id)" />
  </template>
</template>
<style scoped>
.section{grid-column:1/-1;margin:10px 2px -4px;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight)}
</style>
