<script setup lang="ts">
import { BBentoGrid, BChip, BIcon, BMediaTile, BPressButton, BTile } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const { state } = useBitten();
const emit = defineEmits<{ open: [id: string]; go: [view: string] }>();
const filter = ref<'all' | 'fav'>('all');
const items = computed(() => (filter.value === 'fav' ? state.assets.filter((a) => a.favorite) : state.assets));
</script>
<template>
  <section class="view">
    <header class="head"><h1>갤러리</h1>
      <div class="chips" role="group" aria-label="보기"><BChip :pressed="filter === 'all'" @toggle="filter = 'all'">전체</BChip><BChip :pressed="filter === 'fav'" @toggle="filter = 'fav'">즐겨찾기</BChip></div>
    </header>
    <BBentoGrid v-if="!items.length">
      <BTile :span="4" class="empty">
        <BIcon :name="filter === 'fav' ? 'heart' : 'photos'" :size="32" />
        <p>{{ filter === 'fav' ? '즐겨찾기한 이미지가 없어요. 뷰어에서 하트를 눌러 보세요.' : '아직 결과가 없어요.' }}</p>
        <BPressButton v-if="filter === 'all'" variant="primary" @click="emit('go', 'create')">이미지 만들기</BPressButton>
      </BTile>
    </BBentoGrid>
    <!-- 사진 앱처럼 정사각 격자로 고르게 채운다(VD-13). 원본 비율은 뷰어에서 본다. -->
    <BBentoGrid v-else animate class="photos">
      <BMediaTile v-for="a in items" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id)" :alt="a.prompt" @select="emit('open', a.id)" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.chips{display:flex;gap:8px}
.empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 20px;color:var(--ink-muted)}
.empty p{margin:0}
.photos{--gap-tile:4px;--r-tile:6px}
.photos :deep(.b-tile){--r-tile:6px;border-radius:6px}
@media (min-width:768px){.photos{--cols:6 !important;--gap-tile:6px}}
@media (max-width:767px){.photos{--cols:3 !important}}
</style>
