<script setup lang="ts">
import { BBentoGrid, BChip, BMediaTile } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const { state } = useBitten();
const emit = defineEmits<{ open: [id: string] }>();
const filter = ref<'all' | 'fav'>('all');
const items = computed(() => (filter.value === 'fav' ? state.assets.filter((a) => a.favorite) : state.assets));
</script>
<template>
  <section class="view">
    <header class="head"><h1>갤러리</h1>
      <div class="chips"><BChip :pressed="filter === 'all'" @toggle="filter = 'all'">전체</BChip><BChip :pressed="filter === 'fav'" @toggle="filter = 'fav'">♥ 즐겨찾기</BChip></div>
    </header>
    <p v-if="!items.length" class="empty">{{ filter === 'fav' ? '즐겨찾기한 이미지가 없어요.' : '아직 결과가 없어요.' }}</p>
    <BBentoGrid>
      <BMediaTile v-for="a in items" :key="a.id" :span="a.width > a.height ? 2 : 1" :ratio="a.width / a.height" :src="api.fileUrl(a.id)" :alt="a.prompt" @select="emit('open', a.id)" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.chips{display:flex;gap:8px}
.empty{color:var(--ink-muted)}
</style>
